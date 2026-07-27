import "./index.css";
import { MyComposition } from "./Composition";
import {
  MUSIC_PLAYER_DEFAULT_SECONDS,
  MUSIC_PLAYER_FPS,
  MUSIC_PLAYER_HEIGHT,
  MUSIC_PLAYER_WIDTH,
  MusicPlayerStudioShowcase,
  calculateMusicPlayerMetadata,
  musicPlayerStudioSchema,
} from "./MusicPlayer";
import { Composition } from "remotion";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <MyComposition />
      <Composition
        id="音乐播放器"
        component={MusicPlayerStudioShowcase}
        schema={musicPlayerStudioSchema}
        calculateMetadata={calculateMusicPlayerMetadata}
        durationInFrames={MUSIC_PLAYER_DEFAULT_SECONDS * MUSIC_PLAYER_FPS}
        fps={MUSIC_PLAYER_FPS}
        width={MUSIC_PLAYER_WIDTH}
        height={MUSIC_PLAYER_HEIGHT}
        defaultProps={{
          "标题": "灵动播放器",
          "歌手": "数据故事引擎1",
          "专辑": "cry for me",
          "封面图": "",
          "背景图": "",
          "背景视频": "",
          "音乐文件": "media/audio-1785148666810-Michita---Cry-For-Me-feat.-Ami.mp3",
          "歌词文本": "[00:00.00]让封面先呼吸，背景慢慢亮起来\n[00:05.00]声音不是背景，而是画面的时间轴\n[00:10.00]歌词像光一样浮现，又安静地退场\n[00:16.00]波形、光晕、进度，都跟随音乐生长\n[00:23.00]这不是播放器皮肤，是一支可以渲染的视频\n[00:31.00]导入封面、背景、歌词和 mp3，就能生成成片\n[00:39.00]优美、生动、灵动，但不杂乱",
          "歌词文件": "",
          "视频时长秒": 0,
          "循环播放音乐": false,
          "主色": "#d8ff7a",
          "副色": "#86d7ff",
        }}
      />
    </>
  );
};
