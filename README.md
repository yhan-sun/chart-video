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
npm run dev
```

- `npm run dev` 会同时启动中文素材导入面板：`http://localhost:5174`
- 同一个命令也会启动 Remotion 预览：`http://localhost:3000`
- 只想单独打开 Remotion Studio 时，可以运行 `npm run studio`

Remotion Studio 顶部菜单 `File / View / Composition` 是官方工具界面，不能由项目代码汉化；素材导入请使用中文导入面板。预览时在 Remotion Studio 左侧打开：

- `数据故事引擎`：时间序列数据影片
- `音乐播放器`：封面 / 背景图或背景视频 / 歌词 / mp3 音乐播放器影片

## 渲染

```console
npm run render:data
npm run render:player
```

## 中文入口

数据故事主文件在 `src/Composition.tsx`，音乐播放器主文件在 `src/MusicPlayer.tsx`，音乐播放器在 Remotion Studio 里的中文默认参数写在 `src/Root.tsx` 的「音乐播放器」composition 中。

- 修改 `sourceSeries` 可替换中文或英文时间序列数据。
- 修改 `storyBeats` 可定制中文叙事节拍，例如上涨、暴跌、平台期、反转、高潮。
- 全局中文配置集中在 `src/localization.ts`：`APP_LOCALE`、中文 UI 文案、中文字体栈。
- `src/index.ts` 会设置 `document.documentElement.lang = "zh-CN"`，`src/index.css` 会全局应用中文字体。

## 音乐播放器导入

运行 `npm run dev` 后打开中文素材导入面板：

```text
http://localhost:5174
```

支持：

- 点击选择单个文件
- 拖入单个文件到对应卡片
- 把多个文件一起拖到页面顶部
- 选择整个素材文件夹自动识别
- 粘贴本地文件或文件夹路径自动复制导入
- 一键打开 `public/media/` 文件夹

导入面板会自动复制文件到 `public/media/`，并自动更新 `src/playerAssets.ts` 和 `src/Root.tsx` 里的中文默认参数。你不需要在 Remotion Studio 的英文菜单里找导入功能。

如果音乐来自 `/Users/...`、`file://...` 或网易云音乐等本地目录，不要直接填到 Remotion Studio 的「音乐文件」里；请粘贴到中文导入面板的「本地文件或文件夹路径」，系统会复制成 `media/...` 后再写入配置。

也可以手动把用户素材放到 `public/media/`，例如：

```text
public/media/cover.jpg
public/media/background.jpg
public/media/background.mp4
public/media/song.mp3
public/media/lyrics.lrc
```

手动导入时，打开 `src/Root.tsx`，在「音乐播放器」composition 的 `defaultProps` 里填写：

```ts
"标题": "歌曲标题",
"歌手": "歌手 / 创作者",
"专辑": "专辑或视频系列名",
"封面图": "media/cover.jpg",
"背景图": "media/background.jpg",
"背景视频": "media/background.mp4",
"音乐文件": "media/song.mp3",
"歌词文件": "media/lyrics.lrc",
"歌词文本": "[00:00.00]第一句歌词\n[00:05.20]第二句歌词",
"视频时长秒": 0,
"循环播放音乐": false,
"主色": "#d8ff7a",
"副色": "#86d7ff",
```

说明：

- `封面图`、`背景图`、`背景视频`、`音乐文件`、`歌词文件` 支持 `public/` 下的本地文件，也支持远程 URL。
- `背景图` 用图片背景；`背景视频` 用视频背景，支持 mp4 / webm / mov，会静音循环。
- `歌词文件` 用歌词文件；不想建文件时，也可以直接用 `歌词文本` 写 LRC 文本。
- `视频时长秒` 填 `0` 表示跟随音频；未导入音乐时会使用 45 秒预览时长。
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
