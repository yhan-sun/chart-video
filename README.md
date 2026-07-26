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

在 Remotion Studio 中打开 `DataStoryEngine` composition。

## 渲染

```console
npx remotion render DataStoryEngine out/data-story-engine.mp4
```

## 中文入口

原型主文件在 `src/Composition.tsx`。

- 修改 `sourceSeries` 可替换中文或英文时间序列数据。
- 修改 `storyBeats` 可定制中文叙事节拍，例如上涨、暴跌、平台期、反转、高潮。
- 全局中文配置集中在 `src/localization.ts`：`APP_LOCALE`、中文 UI 文案、中文字体栈。
- `src/index.ts` 会设置 `document.documentElement.lang = "zh-CN"`，`src/index.css` 会全局应用中文字体。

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
