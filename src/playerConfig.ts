import type { MusicPlayerProps } from "./MusicPlayer";
import { importedPlayerAssets } from "./playerAssets";

// 兼容旧英文字段的配置快照。Remotion Studio 使用 src/Root.tsx 里的中文
// defaultProps；中文素材导入面板会同步更新 src/Root.tsx 和 src/playerAssets.ts。
// 本地素材文件放到 public/media/ 下，填 "media/文件名" 即可。
export const playerConfig = {
  title: importedPlayerAssets.title ?? "灵动播放器",
  artist: importedPlayerAssets.artist ?? "数据故事引擎",
  album: importedPlayerAssets.album ?? "中文歌词 / 音乐可视化模板",

  // 封面图：支持 media/cover.jpg，也支持网络 URL（http://...）
  coverSrc: importedPlayerAssets.coverSrc ?? "",

  // 背景图：支持 media/background.jpg，也支持网络 URL
  backgroundSrc: importedPlayerAssets.backgroundSrc ?? "",

  // 背景视频：支持 media/background.mp4，也支持网络 URL（优先于背景图）
  backgroundVideoSrc: importedPlayerAssets.backgroundVideoSrc ?? "",

  // 音乐文件：支持 media/song.mp3，也支持网络 URL
  audioSrc: importedPlayerAssets.audioSrc ?? "",

  // 歌词文件：支持 media/lyrics.lrc
  lyricsSrc: importedPlayerAssets.lyricsSrc ?? "",

  // 纯文本歌词（未提供歌词文件时生效）
  lyrics:
    importedPlayerAssets.lyrics ??
    "[00:00.00]让封面先呼吸，背景慢慢亮起来\n" +
    "[00:05.00]声音不是背景，而是画面的时间轴\n" +
    "[00:10.00]歌词像光一样浮现，又安静地退场\n" +
    "[00:16.00]波形、光晕、进度，都跟随音乐生长\n" +
    "[00:23.00]这不是播放器皮肤，是一支可以渲染的视频\n" +
    "[00:31.00]导入封面、背景、歌词和 mp3，就能生成成片\n" +
    "[00:39.00]优美、生动、灵动，但不杂乱",

  durationInSeconds: importedPlayerAssets.durationInSeconds ?? 45,
  loopAudio: importedPlayerAssets.loopAudio ?? false,

  // 主题配色（支持 Hex 颜色代码）
  accentColor: importedPlayerAssets.accentColor ?? "#d8ff7a",
  secondaryColor: importedPlayerAssets.secondaryColor ?? "#86d7ff",
} satisfies MusicPlayerProps;
