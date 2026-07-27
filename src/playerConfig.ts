import type { MusicPlayerProps } from "./MusicPlayer";
import { importedPlayerAssets } from "./playerAssets";

// 只需要改这个文件，就能替换音乐播放器素材。
// 本地素材请放在 public/media/ 下面，然后填写成 media/文件名。
// 例如：public/media/cover.jpg -> coverSrc: "media/cover.jpg"
export const playerConfig = {
  title: importedPlayerAssets.title ?? "灵动播放器",
  artist: importedPlayerAssets.artist ?? "数据故事引擎",
  album: importedPlayerAssets.album ?? "中文歌词 / 音乐可视化模板",

  // 封面图：支持 jpg / png / webp，也支持远程 URL。
  // 示例：coverSrc: "media/cover.jpg",
  coverSrc: importedPlayerAssets.coverSrc,

  // 背景图：支持 jpg / png / webp，也支持远程 URL。
  // 示例：backgroundSrc: "media/background.jpg",
  backgroundSrc: importedPlayerAssets.backgroundSrc,

  // 背景视频：支持 mp4 / webm / mov，也支持远程 URL。会静音循环播放。
  // 示例：backgroundVideoSrc: "media/background.mp4",
  backgroundVideoSrc: importedPlayerAssets.backgroundVideoSrc,

  // 音乐：支持 mp3 / wav / m4a，也支持远程 URL。
  // 示例：audioSrc: "media/song.mp3",
  audioSrc: importedPlayerAssets.audioSrc,

  // 歌词文件：支持 lrc / txt，也支持远程 URL。
  // 示例：lyricsSrc: "media/lyrics.lrc",
  // 如果填写 lyricsSrc，会优先读取歌词文件。
  lyricsSrc: importedPlayerAssets.lyricsSrc,

  // 直接写歌词：支持 LRC 时间戳。也可以直接写普通多行歌词，系统会自动分配时间。
  lyrics:
    importedPlayerAssets.lyrics ??
    "[00:00.00]让封面先呼吸，背景慢慢亮起来\n" +
    "[00:05.00]声音不是背景，而是画面的时间轴\n" +
    "[00:10.00]歌词像光一样浮现，又安静地退场\n" +
    "[00:16.00]波形、光晕、进度，都跟随音乐生长\n" +
    "[00:23.00]这不是播放器皮肤，是一支可以渲染的视频\n" +
    "[00:31.00]导入封面、背景、歌词和 mp3，就能生成成片\n" +
    "[00:39.00]优美、生动、灵动，但不杂乱",

  // 不填 durationInSeconds 时，如果 audioSrc 有效，会自动读取音乐时长。
  durationInSeconds: importedPlayerAssets.durationInSeconds,
  loopAudio: importedPlayerAssets.loopAudio ?? false,

  // 主题色。
  accentColor: importedPlayerAssets.accentColor ?? "#d8ff7a",
  secondaryColor: importedPlayerAssets.secondaryColor ?? "#86d7ff",
} satisfies MusicPlayerProps;
