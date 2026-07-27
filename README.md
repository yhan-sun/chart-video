# Data Story Engine / 数据故事引擎

一个面向下一代时间序列影片的 Remotion 原型。

项目定位是 **Motion Design Engine**，不是图表库。它会把时间序列转成一支被导演过的 15 秒数据影片，并且已经支持中文标题、中文故事节点、中文时间标签和中文 UI 文案。

- Timeline Composer 故事节拍
- 线性横坐标推进：每一帧位移一致，避免忽快忽慢
- 叙事节拍独立于横轴速度
- 稳定数字显示
- 零抖动布局：不使用持续 camera drift、粒子环绕或 beat 缩放
- 克制 Glow、Light、Fog、Grain、Depth
- 横坐标随数据推进水平移动
- 只有数据曲线、横坐标和数值随时间线推进

## 运行

```console
npm run assets
npm run dev
```

- `npm run assets` 启动中文素材导入面板：`http://localhost:5174`
- `npm run dev` 启动 Remotion 预览：`http://localhost:3000`

Remotion Studio 顶部菜单 `File / View / Composition` 是官方工具界面，不能由项目代码汉化；素材导入请使用中文导入面板。预览时在 Remotion Studio 左侧打开：

- `数据故事引擎`：时间序列数据影片
- `音乐播放器`：封面 / 背景图或背景视频 / 歌词 / mp3 音乐播放器影片

## 渲染

```console
npm run render:data
npm run render:player
```

## 中文入口

数据故事主文件在 `src/Composition.tsx`，音乐播放器主文件在 `src/MusicPlayer.tsx`，音乐播放器素材配置在 `src/playerConfig.ts`。

- 修改 `sourceSeries` 可替换中文或英文时间序列数据。
- 修改 `storyBeats` 可定制中文叙事节拍，例如上涨、暴跌、平台期、反转、高潮。
- 全局中文配置集中在 `src/localization.ts`：`APP_LOCALE`、中文 UI 文案、中文字体栈。
- `src/index.ts` 会设置 `document.documentElement.lang = "zh-CN"`，`src/index.css` 会全局应用中文字体。

## 音乐播放器导入

打开中文素材导入面板：

```text
http://localhost:5174
```

支持：

- 点击选择单个文件
- 拖入单个文件到对应卡片
- 把多个文件一起拖到页面顶部
- 选择整个素材文件夹自动识别
- 一键打开 `public/media/` 文件夹

导入面板会自动复制文件到 `public/media/`，并自动更新 `src/playerAssets.ts`。你不需要在 Remotion Studio 的英文菜单里找导入功能。

也可以手动把用户素材放到 `public/media/`，例如：

```text
public/media/cover.jpg
public/media/background.jpg
public/media/background.mp4
public/media/song.mp3
public/media/lyrics.lrc
```

手动导入时，打开 `src/playerConfig.ts` 或 `src/playerAssets.ts` 填写：

```ts
title: "歌曲标题",
artist: "歌手 / 创作者",
album: "专辑或视频系列名",
coverSrc: "media/cover.jpg",
backgroundSrc: "media/background.jpg",
backgroundVideoSrc: "media/background.mp4",
audioSrc: "media/song.mp3",
lyricsSrc: "media/lyrics.lrc",
lyrics: "[00:00.00]第一句歌词\n[00:05.20]第二句歌词",
accentColor: "#d8ff7a",
secondaryColor: "#86d7ff",
```

说明：

- `coverSrc`、`backgroundSrc`、`backgroundVideoSrc`、`audioSrc`、`lyricsSrc` 支持 `public/` 下的本地文件，也支持远程 URL。
- `backgroundSrc` 用图片背景；`backgroundVideoSrc` 用视频背景，支持 mp4 / webm / mov，会静音循环。
- `lyricsSrc` 用歌词文件；不想建文件时，也可以直接用 `lyrics` 写 LRC 文本或数组：`[{ "time": 0, "text": "第一句" }]`。
- 如果传入 mp3 且没有指定 `durationInSeconds`，composition 会尽量自动使用音频时长。
- 如果暂时不传素材，会使用内置动态封面、环境背景和默认中文歌词，方便先预览效果。

主流程：

```text
时间序列数据
  -> 故事节拍
  -> 线性横坐标时间线
  -> 稳定中文 UI
  -> x 方向匀速路径揭示
  -> 数字随数据推进
  -> 横坐标匀速移动
  -> 静态光场与景深
  -> 视频渲染
```

音乐播放器流程：

```text
封面 / 背景图或背景视频 / 歌词文件 / mp3
  -> 中文歌词时间线
  -> 音频驱动波形
  -> 呼吸封面与动态光场
  -> 线性播放进度
  -> 优雅播放器视频
```
