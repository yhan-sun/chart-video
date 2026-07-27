import { z } from "zod";
import {
  getAudioDurationInSeconds,
  useWindowedAudioData,
  visualizeAudioWaveform,
} from "@remotion/media-utils";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  cancelRender,
  continueRender,
  delayRender,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  Video,
} from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import { APP_LOCALE, CHINESE_FONT_STACK, zhCopy } from "./localization";

export const MUSIC_PLAYER_WIDTH = 1920;
export const MUSIC_PLAYER_HEIGHT = 1080;
export const MUSIC_PLAYER_FPS = 30;
export const MUSIC_PLAYER_DEFAULT_SECONDS = 45;
const PLAYER_MIN_SECONDS = 8;
const VISUALIZER_BARS = 52;

type LyricLine = {
  time: number;
  text: string;
};

const fallbackLyrics: LyricLine[] = [
  { time: 0, text: "让封面先呼吸，背景慢慢亮起来" },
  { time: 5, text: "声音不是背景，而是画面的时间轴" },
  { time: 10, text: "歌词像光一样浮现，又安静地退场" },
  { time: 16, text: "波形、光晕、进度，都跟随音乐生长" },
  { time: 23, text: "这不是播放器皮肤，是一支可以渲染的视频" },
  { time: 31, text: "导入封面、背景、歌词和 mp3，就能生成成片" },
  { time: 39, text: "优美、生动、灵动，但不杂乱" },
];

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const smoothStep = (value: number) => {
  const progress = clamp(value);
  return progress * progress * progress * (progress * (progress * 6 - 15) + 10);
};

const LYRIC_TRANSITION_SECONDS = 0.72;

const isExternalAsset = (src: string) =>
  /^(https?:\/\/|data:|blob:)/i.test(src.trim());

const isLocalDiskPath = (src: string) =>
  /^(file:\/\/|~\/|\/(?!media\/|public\/)|[a-z]:[\\/])/i.test(src);

const resolveAssetSrc = (src?: string) => {
  const normalized = src?.trim();
  if (!normalized) {
    return null;
  }

  if (isExternalAsset(normalized)) {
    return normalized;
  }

  const slashNormalized = normalized.replace(/\\/g, "/");
  const publicPathIndex = slashNormalized.lastIndexOf("/public/");
  if (publicPathIndex !== -1) {
    return staticFile(slashNormalized.slice(publicPathIndex + "/public/".length));
  }

  if (isLocalDiskPath(slashNormalized)) {
    return null;
  }

  return staticFile(slashNormalized.replace(/^\/?public\//, "").replace(/^\//, ""));
};

const isVideoAsset = (src?: string) =>
  Boolean(src?.trim().match(/\.(mp4|webm|mov|m4v)(\?.*)?$/i));

const formatTimestamp = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
};

const parseTimestamp = (minutes: string, seconds: string, fraction?: string) => {
  const decimal = fraction ? Number(`0.${fraction.padEnd(3, "0")}`) : 0;
  return Number(minutes) * 60 + Number(seconds) + decimal;
};

const parseLyrics = (lyrics: MusicPlayerProps["lyrics"]) => {
  if (!lyrics) {
    return [];
  }

  if (Array.isArray(lyrics)) {
    return lyrics
      .filter((line) => line.text.trim().length > 0)
      .sort((a, b) => a.time - b.time);
  }

  const timestampPattern = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const timedLines = lyrics
    .split(/\r?\n/)
    .flatMap((line) => {
      const matches = Array.from(line.matchAll(timestampPattern));
      const text = line.replace(timestampPattern, "").trim();
      if (matches.length === 0 || text.length === 0) {
        return [];
      }

      return matches.map((match) => ({
        time: parseTimestamp(match[1], match[2], match[3]),
        text,
      }));
    })
    .sort((a, b) => a.time - b.time);

  if (timedLines.length > 0) {
    return timedLines;
  }

  return lyrics
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text, index) => ({
      time: index * 4.5,
      text,
    }));
};

const getActiveLyricIndex = (lines: LyricLine[], seconds: number) => {
  const index = lines.findIndex((line, lineIndex) => {
    const nextLine = lines[lineIndex + 1];
    return seconds >= line.time && (!nextLine || seconds < nextLine.time);
  });

  return index === -1 ? 0 : index;
};

const getLyricScrollPosition = (lines: LyricLine[], seconds: number) => {
  const activeIndex = getActiveLyricIndex(lines, seconds);
  const nextLine = lines[activeIndex + 1];

  if (!nextLine) {
    return activeIndex;
  }

  const transitionStart = nextLine.time - LYRIC_TRANSITION_SECONDS;
  const transitionProgress = smoothStep(
    (seconds - transitionStart) / LYRIC_TRANSITION_SECONDS,
  );

  return activeIndex + transitionProgress;
};

const resolveExplicitDuration = (durationInSeconds?: number) => {
  if (!Number.isFinite(durationInSeconds) || !durationInSeconds) {
    return undefined;
  }

  return durationInSeconds > 0 ? durationInSeconds : undefined;
};

const calculateMusicPlayerDurationInFrames = async (props: MusicPlayerProps) => {
  const explicitDuration = resolveExplicitDuration(props.durationInSeconds);
  const audioSrc = resolveAssetSrc(props.audioSrc);
  let durationInSeconds = explicitDuration ?? MUSIC_PLAYER_DEFAULT_SECONDS;

  if (!explicitDuration && audioSrc) {
    try {
      durationInSeconds = await getAudioDurationInSeconds(audioSrc);
    } catch {
      durationInSeconds = MUSIC_PLAYER_DEFAULT_SECONDS;
    }
  }

  return (
    Math.max(PLAYER_MIN_SECONDS, Math.ceil(durationInSeconds)) *
    MUSIC_PLAYER_FPS
  );
};

const useLyricsFile = (lyricsSrc?: string) => {
  const resolvedLyricsSrc = resolveAssetSrc(lyricsSrc);
  const [lyricsText, setLyricsText] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedLyricsSrc) {
      setLyricsText(null);
      return;
    }

    const handle = delayRender(`加载歌词文件 ${resolvedLyricsSrc}`);
    let cancelled = false;
    let completed = false;

    const finish = () => {
      if (!completed) {
        completed = true;
        continueRender(handle);
      }
    };

    fetch(resolvedLyricsSrc)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`无法读取歌词文件：${resolvedLyricsSrc}`);
        }

        return response.text();
      })
      .then((text) => {
        if (!cancelled) {
          setLyricsText(text);
        }

        finish();
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          cancelRender(error instanceof Error ? error : new Error(String(error)));
        }

        finish();
      });

    return () => {
      cancelled = true;
      finish();
    };
  }, [resolvedLyricsSrc]);

  return lyricsText;
};

export const musicPlayerSchema = z.object({
  title: z.string().describe("歌曲标题"),
  artist: z.string().describe("歌手 / 艺术家"),
  album: z.string().describe("专辑 / 系列"),
  coverSrc: z.string().optional().describe("封面图路径 (如 media/cover.jpg 或网络URL)"),
  backgroundSrc: z.string().optional().describe("背景图路径 (如 media/bg.jpg 或网络URL)"),
  backgroundVideoSrc: z.string().optional().describe("背景视频路径 (如 media/bg.mp4 或网络URL)"),
  audioSrc: z.string().optional().describe("音乐文件路径 (如 media/song.mp3 或网络URL)"),
  lyrics: z.string().optional().describe("歌词文本 (支持 LRC 时间戳多行文本)"),
  lyricsSrc: z.string().optional().describe("歌词文件路径 (如 media/lyrics.lrc)"),
  durationInSeconds: z.number().optional().describe("视频时长 (秒)"),
  loopAudio: z.boolean().optional().describe("是否循环播放音频"),
  accentColor: z.string().describe("主主题色 (HEX颜色)"),
  secondaryColor: z.string().describe("副主题色 (HEX颜色)"),
});

export type MusicPlayerProps = z.infer<typeof musicPlayerSchema>;

export const musicPlayerStudioSchema = z.object({
  标题: z.string().describe("歌曲标题"),
  歌手: z.string().describe("歌手 / 创作者"),
  专辑: z.string().describe("专辑 / 系列"),
  封面图: z.string().describe("封面图路径，留空使用内置封面"),
  背景图: z.string().describe("背景图路径，和背景视频二选一"),
  背景视频: z.string().describe("背景视频路径，优先于背景图"),
  音乐文件: z.string().describe("音乐文件路径，留空静音预览"),
  歌词文本: z.string().describe("直接填写歌词，支持 LRC 时间戳"),
  歌词文件: z.string().describe("歌词文件路径，填写后优先使用"),
  视频时长秒: z.number().describe("0 表示跟随音频，未导入音乐时使用 45 秒"),
  循环播放音乐: z.boolean().describe("是否循环播放音乐"),
  主色: z.string().describe("主主题色 HEX"),
  副色: z.string().describe("副主题色 HEX"),
});

export type MusicPlayerStudioProps = z.infer<typeof musicPlayerStudioSchema>;

const mapStudioPropsToMusicPlayerProps = (
  props: MusicPlayerStudioProps,
): MusicPlayerProps => {
  return {
    title: props.标题,
    artist: props.歌手,
    album: props.专辑,
    coverSrc: props.封面图,
    backgroundSrc: props.背景图,
    backgroundVideoSrc: props.背景视频,
    audioSrc: props.音乐文件,
    lyrics: props.歌词文本,
    lyricsSrc: props.歌词文件,
    durationInSeconds: resolveExplicitDuration(props.视频时长秒),
    loopAudio: props.循环播放音乐,
    accentColor: props.主色,
    secondaryColor: props.副色,
  };
};

export const calculateMusicPlayerMetadata: CalculateMetadataFunction<
  MusicPlayerStudioProps
> = async ({ props }) => {
  return {
    durationInFrames: await calculateMusicPlayerDurationInFrames(
      mapStudioPropsToMusicPlayerProps(props),
    ),
  };
};

export const MusicPlayerStudioShowcase: React.FC<MusicPlayerStudioProps> = (
  props,
) => {
  return <MusicPlayerShowcase {...mapStudioPropsToMusicPlayerProps(props)} />;
};

export const MusicPlayerShowcase: React.FC<MusicPlayerProps> = ({
  title,
  artist,
  album,
  coverSrc,
  backgroundSrc,
  backgroundVideoSrc,
  audioSrc,
  lyrics,
  lyricsSrc,
  loopAudio = false,
  accentColor,
  secondaryColor,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const seconds = frame / fps;
  const durationSeconds = durationInFrames / fps;
  const progress = clamp(frame / Math.max(1, durationInFrames - 1));
  const cover = resolveAssetSrc(coverSrc);
  const resolvedBackground = resolveAssetSrc(backgroundSrc);
  const backgroundVideo =
    resolveAssetSrc(backgroundVideoSrc) ??
    (isVideoAsset(backgroundSrc) ? resolvedBackground : null);
  const background = backgroundVideo ? null : resolvedBackground;
  const audio = resolveAssetSrc(audioSrc);
  const lyricsFileText = useLyricsFile(lyricsSrc);
  const effectiveLyrics = lyricsFileText ?? lyrics;
  const lyricLines = useMemo(() => {
    const parsed = parseLyrics(effectiveLyrics);
    return parsed.length > 0 ? parsed : fallbackLyrics;
  }, [effectiveLyrics]);
  const lyricScrollPosition = getLyricScrollPosition(lyricLines, seconds);
  const entrance = spring({
    frame,
    fps,
    config: { damping: 180, stiffness: 54, mass: 0.9 },
  });
  const breath = Math.sin(seconds * 0.68) * 0.5 + 0.5;
  const coverLift = Math.sin(seconds * 0.52) * 7;
  const lightTravel = interpolate(progress, [0, 1], [-220, 220], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill lang={APP_LOCALE} style={playerStyles.stage}>
      <PlayerBackground
        accentColor={accentColor}
        background={background}
        backgroundVideo={backgroundVideo}
        breath={breath}
        lightTravel={lightTravel}
        secondaryColor={secondaryColor}
      />
      {audio ? <Audio loop={loopAudio} src={audio} volume={0.95} /> : null}
      <div
        style={{
          ...playerStyles.shell,
          opacity: entrance,
          transform: `translate3d(0, ${(1 - entrance) * 36}px, 0)`,
        }}
      >
        <section style={playerStyles.coverColumn}>
          <div
            style={{
              ...playerStyles.coverGlow,
              background: `radial-gradient(circle, ${accentColor}44 0%, ${secondaryColor}18 42%, transparent 70%)`,
              opacity: 0.44 + breath * 0.16,
              transform: `scale(${0.98 + breath * 0.04})`,
            }}
          />
          <div
            style={{
              ...playerStyles.coverFrame,
              boxShadow: `0 38px 120px rgba(0,0,0,0.42), 0 0 ${34 + breath * 18}px ${accentColor}24`,
              transform: `translate3d(0, ${coverLift}px, 0) rotate(${(breath - 0.5) * 1.5}deg)`,
            }}
          >
            {cover ? (
              <Img src={cover} style={playerStyles.coverImage} />
            ) : (
              <GeneratedCover
                accentColor={accentColor}
                secondaryColor={secondaryColor}
                title={title}
              />
            )}
          </div>
          <div style={playerStyles.albumMeta}>
            <span style={{ color: accentColor }}>{album}</span>
          </div>
        </section>

        <section style={playerStyles.infoColumn}>
          <div style={playerStyles.eyebrow}>{zhCopy.musicEyebrow}</div>
          <div style={playerStyles.trackTitle}>{title}</div>
          <div style={playerStyles.artist}>{artist}</div>

          <LyricsStack
            accentColor={accentColor}
            lines={lyricLines}
            scrollPosition={lyricScrollPosition}
          />

          <PlaybackRail
            accentColor={accentColor}
            currentSeconds={seconds}
            durationSeconds={durationSeconds}
            progress={progress}
            secondaryColor={secondaryColor}
          />

          <AudioVisualizer
            accentColor={accentColor}
            audioSrc={audio}
            frame={frame}
            fps={fps}
            progress={progress}
            secondaryColor={secondaryColor}
          />
        </section>
      </div>
    </AbsoluteFill>
  );
};

const PlayerBackground: React.FC<{
  accentColor: string;
  background: string | null;
  backgroundVideo: string | null;
  breath: number;
  lightTravel: number;
  secondaryColor: string;
}> = ({
  accentColor,
  background,
  backgroundVideo,
  breath,
  lightTravel,
  secondaryColor,
}) => {
  return (
    <AbsoluteFill style={playerStyles.background}>
      {backgroundVideo ? (
        <Video
          loop
          muted
          src={backgroundVideo}
          style={{
            ...playerStyles.backgroundImage,
            opacity: 0.3 + breath * 0.06,
            transform: `translate3d(${lightTravel * 0.1}px, 0, 0) scale(${1.06 + breath * 0.015})`,
          }}
        />
      ) : background ? (
        <Img
          src={background}
          style={{
            ...playerStyles.backgroundImage,
            opacity: 0.26 + breath * 0.06,
            transform: `translate3d(${lightTravel * 0.16}px, 0, 0) scale(${1.06 + breath * 0.015})`,
          }}
        />
      ) : (
        <div
          style={{
            ...playerStyles.defaultBackground,
            background: `
              radial-gradient(circle at 18% 26%, ${secondaryColor}2f, transparent 32%),
              radial-gradient(circle at 76% 34%, ${accentColor}35, transparent 34%),
              linear-gradient(135deg, #0e1013 0%, #161817 44%, #0b1215 100%)
            `,
          }}
        />
      )}
      <div
        style={{
          ...playerStyles.lightSweep,
          background: `linear-gradient(108deg, transparent 0%, ${accentColor}18 45%, ${secondaryColor}12 58%, transparent 78%)`,
          transform: `translate3d(${lightTravel}px, 0, 0)`,
        }}
      />
      <div
        style={{
          ...playerStyles.radialTint,
          background: `radial-gradient(circle at 42% 42%, transparent 0%, ${accentColor}0d 34%, rgba(0,0,0,0.54) 100%)`,
        }}
      />
      <div style={playerStyles.grain} />
      {!background && !backgroundVideo ? <ImportHint /> : null}
    </AbsoluteFill>
  );
};

const GeneratedCover: React.FC<{
  accentColor: string;
  secondaryColor: string;
  title: string;
}> = ({ accentColor, secondaryColor, title }) => {
  return (
    <div
      style={{
        ...playerStyles.generatedCover,
        background: `
          radial-gradient(circle at 28% 22%, ${accentColor}78, transparent 34%),
          radial-gradient(circle at 72% 70%, ${secondaryColor}70, transparent 38%),
          linear-gradient(145deg, #1f2223 0%, #0d1115 100%)
        `,
      }}
    >
      <div style={playerStyles.generatedCoverMark}>灵动播放器</div>
      <div style={playerStyles.generatedCoverTitle}>{title}</div>
      <div style={playerStyles.generatedCoverLine} />
    </div>
  );
};

const ImportHint: React.FC = () => {
  return (
    <div style={playerStyles.importHint}>
      <div style={playerStyles.importHintTitle}>素材导入方式</div>
      <div style={playerStyles.importHintLine}>1. 运行 npm run dev</div>
      <div style={playerStyles.importHintLine}>2. 打开 http://localhost:5174</div>
      <div style={playerStyles.importHintLine}>3. 在左侧选择「音乐播放器」预览</div>
    </div>
  );
};

const LyricsStack: React.FC<{
  accentColor: string;
  lines: LyricLine[];
  scrollPosition: number;
}> = ({ accentColor, lines, scrollPosition }) => {
  const centerY = 122;
  const rowHeight = 64;
  const visibleLines = lines
    .map((line, index) => ({
      distance: index - scrollPosition,
      index,
      line,
    }))
    .filter((entry) => Math.abs(entry.distance) < 3.2);

  return (
    <div style={playerStyles.lyricsPanel}>
      {visibleLines.map(({ line, distance, index }) => {
        const absoluteDistance = Math.abs(distance);
        const focus = clamp(1 - absoluteDistance);
        const opacity = clamp(1 - absoluteDistance * 0.32, 0.12, 1);

        return (
          <div
            key={`${line.time}-${index}`}
            style={{
              ...playerStyles.lyricLine,
              color: `rgba(255,253,247, ${0.44 + focus * 0.56})`,
              fontSize: 25 + focus * 14,
              fontWeight: 540 + focus * 230,
              opacity,
              top: centerY,
              transform: `translate3d(0, ${distance * rowHeight}px, 0) scale(${0.94 + focus * 0.06})`,
            }}
          >
            {line.text}
            <span
              style={{
                ...playerStyles.lyricUnderline,
                background: `linear-gradient(90deg, ${accentColor}, transparent)`,
                opacity: focus * 0.95,
                transform: `scaleX(${0.16 + focus * 0.84})`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};

const PlaybackRail: React.FC<{
  accentColor: string;
  currentSeconds: number;
  durationSeconds: number;
  progress: number;
  secondaryColor: string;
}> = ({
  accentColor,
  currentSeconds,
  durationSeconds,
  progress,
  secondaryColor,
}) => {
  return (
    <div style={playerStyles.playbackBlock}>
      <div style={playerStyles.timeRow}>
        <span>{formatTimestamp(currentSeconds)}</span>
        <span>{formatTimestamp(durationSeconds)}</span>
      </div>
      <div style={playerStyles.rail}>
        <div
          style={{
            ...playerStyles.railFill,
            background: `linear-gradient(90deg, ${accentColor}, ${secondaryColor})`,
            width: `${progress * 100}%`,
          }}
        />
        <span
          style={{
            ...playerStyles.playhead,
            background: accentColor,
            boxShadow: `0 0 22px ${accentColor}99`,
            left: `${progress * 100}%`,
          }}
        />
      </div>
    </div>
  );
};

const AudioVisualizer: React.FC<{
  accentColor: string;
  audioSrc: string | null;
  frame: number;
  fps: number;
  progress: number;
  secondaryColor: string;
}> = ({ accentColor, audioSrc, frame, fps, progress, secondaryColor }) => {
  const seconds = frame / fps;
  if (audioSrc) {
    return (
      <TrackDrivenVisualizer
        accentColor={accentColor}
        audioSrc={audioSrc}
        frame={frame}
        fps={fps}
        secondaryColor={secondaryColor}
      />
    );
  }

  const fallbackValues = createCalmVisualizerValues(
    0.34 + Math.sin(progress * Math.PI * 4) * 0.06,
    seconds,
  );

  return (
    <VisualizerBars
      accentColor={accentColor}
      secondaryColor={secondaryColor}
      values={fallbackValues}
    />
  );
};

const TrackDrivenVisualizer: React.FC<{
  accentColor: string;
  audioSrc: string;
  frame: number;
  fps: number;
  secondaryColor: string;
}> = ({ accentColor, audioSrc, frame, fps, secondaryColor }) => {
  const { audioData, dataOffsetInSeconds } = useWindowedAudioData({
    src: audioSrc,
    frame,
    fps,
    windowInSeconds: 16,
  });

  if (!audioData) {
    return (
      <VisualizerBars
        accentColor={accentColor}
        secondaryColor={secondaryColor}
        values={Array.from({ length: VISUALIZER_BARS }, () => 0.2)}
      />
    );
  }

  const energy = getSmoothedAudioEnergy({
    audioData,
    dataOffsetInSeconds,
    frame,
    fps,
  });

  return (
    <VisualizerBars
      accentColor={accentColor}
      secondaryColor={secondaryColor}
      values={createCalmVisualizerValues(energy, frame / fps)}
    />
  );
};

const getFrameEnergy = ({
  audioData,
  dataOffsetInSeconds,
  frame,
  fps,
}: {
  audioData: NonNullable<
    ReturnType<typeof useWindowedAudioData>["audioData"]
  >;
  dataOffsetInSeconds: number;
  frame: number;
  fps: number;
}) => {
  const waveform = visualizeAudioWaveform({
    audioData,
    dataOffsetInSeconds,
    frame: Math.max(0, frame),
    fps,
    normalize: false,
    numberOfSamples: 32,
    windowInSeconds: 0.9,
  });
  const average =
    waveform.reduce((sum, value) => sum + Math.abs(value), 0) /
    Math.max(1, waveform.length);

  return clamp(Math.sqrt(average) * 1.55, 0.1, 0.9);
};

const getSmoothedAudioEnergy = ({
  audioData,
  dataOffsetInSeconds,
  frame,
  fps,
}: {
  audioData: NonNullable<
    ReturnType<typeof useWindowedAudioData>["audioData"]
  >;
  dataOffsetInSeconds: number;
  frame: number;
  fps: number;
}) => {
  const frames = [frame - 8, frame, frame + 8];
  const energy =
    frames.reduce(
      (sum, sampleFrame) =>
        sum +
        getFrameEnergy({
          audioData,
          dataOffsetInSeconds,
          frame: sampleFrame,
          fps,
        }),
      0,
    ) / frames.length;

  return clamp(energy, 0.12, 0.82);
};

const createCalmVisualizerValues = (energy: number, seconds: number) => {
  return Array.from({ length: VISUALIZER_BARS }, (_, index) => {
    const position = index / Math.max(1, VISUALIZER_BARS - 1);
    const centerBias = 0.58 + Math.sin(position * Math.PI) * 0.42;
    const travellingWave =
      0.5 + 0.5 * Math.sin(position * Math.PI * 5.2 - seconds * 2.1);
    const secondaryWave =
      0.5 + 0.5 * Math.sin(position * Math.PI * 2.4 + seconds * 1.05);

    return clamp(
      0.08 + energy * (0.36 * centerBias + 0.12 * travellingWave + 0.08 * secondaryWave),
      0.08,
      0.78,
    );
  });
};

const VisualizerBars: React.FC<{
  accentColor: string;
  secondaryColor: string;
  values: number[];
}> = ({ accentColor, secondaryColor, values }) => {
  return (
    <div style={playerStyles.visualizer}>
      {values.map((rawValue, index) => {
        const value = Math.pow(clamp(rawValue), 0.78);
        const height = 10 + value * 74;

        return (
          <span
            key={index}
            style={{
              ...playerStyles.visualizerBar,
              background: `linear-gradient(180deg, ${accentColor}, ${secondaryColor})`,
              boxShadow: `0 0 ${4 + value * 12}px ${accentColor}33`,
              height,
              opacity: 0.38 + value * 0.54,
            }}
          />
        );
      })}
    </div>
  );
};

const glass: CSSProperties = {
  background:
    "linear-gradient(145deg, rgba(255,255,255,0.09), rgba(255,255,255,0.03))",
  border: "1px solid rgba(255,255,255,0.12)",
};

const playerStyles: Record<string, CSSProperties> = {
  stage: {
    background: "#0e1013",
    color: "#f4efe4",
    fontFamily: CHINESE_FONT_STACK,
    overflow: "hidden",
    wordBreak: "keep-all",
  },
  background: {
    overflow: "hidden",
  },
  backgroundImage: {
    height: "100%",
    inset: "-2%",
    objectFit: "cover",
    position: "absolute",
    width: "104%",
  },
  defaultBackground: {
    inset: 0,
    position: "absolute",
  },
  lightSweep: {
    height: 660,
    left: -160,
    mixBlendMode: "screen",
    position: "absolute",
    top: 130,
    width: 1960,
  },
  radialTint: {
    inset: 0,
    position: "absolute",
  },
  grain: {
    backgroundImage:
      "radial-gradient(circle at 20% 30%, rgba(255,255,255,0.11) 0 1px, transparent 1px)",
    backgroundSize: "24px 26px",
    inset: 0,
    mixBlendMode: "overlay",
    opacity: 0.07,
    position: "absolute",
  },
  shell: {
    display: "grid",
    gap: 92,
    gridTemplateColumns: "590px 1fr",
    height: "100%",
    padding: "118px 118px 104px",
    position: "relative",
    zIndex: 2,
  },
  coverColumn: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    position: "relative",
  },
  coverGlow: {
    borderRadius: 999,
    height: 660,
    left: -52,
    position: "absolute",
    top: 126,
    width: 660,
  },
  coverFrame: {
    ...glass,
    borderRadius: 28,
    height: 482,
    overflow: "hidden",
    padding: 16,
    position: "relative",
    width: 482,
  },
  coverImage: {
    borderRadius: 18,
    height: "100%",
    objectFit: "cover",
    width: "100%",
  },
  generatedCover: {
    alignItems: "flex-start",
    borderRadius: 18,
    display: "flex",
    flexDirection: "column",
    height: "100%",
    justifyContent: "space-between",
    overflow: "hidden",
    padding: 34,
    width: "100%",
  },
  generatedCoverMark: {
    color: "rgba(255,255,255,0.64)",
    fontSize: 15,
    fontWeight: 760,
    letterSpacing: 1.6,
  },
  generatedCoverTitle: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 46,
    fontWeight: 790,
    lineHeight: 1.08,
    maxWidth: 330,
  },
  generatedCoverLine: {
    background: "rgba(255,255,255,0.78)",
    borderRadius: 99,
    height: 3,
    width: 132,
  },
  importHint: {
    ...glass,
    borderRadius: 18,
    bottom: 58,
    color: "rgba(244,239,228,0.72)",
    left: 64,
    padding: "20px 24px",
    position: "absolute",
    width: 460,
    zIndex: 1,
  },
  importHintTitle: {
    color: "rgba(244,239,228,0.94)",
    fontSize: 20,
    fontWeight: 760,
    marginBottom: 12,
  },
  importHintLine: {
    fontSize: 16,
    lineHeight: 1.65,
  },
  albumMeta: {
    color: "rgba(244,239,228,0.58)",
    fontSize: 16,
    fontWeight: 650,
    letterSpacing: 0.8,
    marginTop: 32,
  },
  infoColumn: {
    alignSelf: "center",
    minWidth: 0,
    paddingTop: 10,
  },
  eyebrow: {
    color: "rgba(244,239,228,0.5)",
    fontSize: 15,
    fontWeight: 760,
    letterSpacing: 1.8,
    marginBottom: 24,
  },
  trackTitle: {
    color: "rgba(244,239,228,0.96)",
    fontSize: 78,
    fontWeight: 800,
    letterSpacing: 0,
    lineHeight: 1,
  },
  artist: {
    color: "rgba(244,239,228,0.58)",
    fontSize: 25,
    fontWeight: 540,
    marginTop: 18,
  },
  lyricsPanel: {
    height: 292,
    marginTop: 54,
    overflow: "hidden",
    position: "relative",
  },
  lyricLine: {
    left: 0,
    lineHeight: 1.22,
    position: "absolute",
    top: 106,
    transformOrigin: "0% 50%",
    width: "100%",
  },
  lyricUnderline: {
    borderRadius: 99,
    bottom: -18,
    display: "block",
    height: 3,
    left: 0,
    position: "absolute",
    transformOrigin: "0% 50%",
    width: 360,
  },
  playbackBlock: {
    marginTop: 28,
    width: "100%",
  },
  timeRow: {
    color: "rgba(244,239,228,0.48)",
    display: "flex",
    fontFeatureSettings: '"tnum"',
    fontSize: 14,
    fontVariantNumeric: "tabular-nums",
    fontWeight: 680,
    justifyContent: "space-between",
    marginBottom: 13,
  },
  rail: {
    background: "rgba(244,239,228,0.14)",
    borderRadius: 999,
    height: 4,
    position: "relative",
  },
  railFill: {
    borderRadius: 999,
    height: "100%",
  },
  playhead: {
    borderRadius: 999,
    height: 14,
    position: "absolute",
    top: -5,
    transform: "translateX(-50%)",
    width: 14,
  },
  visualizer: {
    alignItems: "center",
    display: "flex",
    gap: 6,
    height: 106,
    marginTop: 30,
    overflow: "hidden",
    width: "100%",
  },
  visualizerBar: {
    borderRadius: 99,
    display: "block",
    flex: 1,
    minWidth: 5,
  },
};
