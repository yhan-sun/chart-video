# 素材导入

把用户导入的播放器素材放在这里，例如：

- `cover.jpg`
- `background.jpg`
- `background.mp4`
- `song.mp3`
- `lyrics.lrc`
- `example-lyrics.lrc` 是示例歌词文件，可以复制后改成自己的歌词。

推荐启动一体开发服务：

```console
npm run dev
```

然后访问 `http://localhost:5174`，可以选择文件、拖入文件、选择整个文件夹、粘贴本地路径，也可以一键打开当前素材文件夹；同一个命令会同时启动 `http://localhost:3000` 的 Remotion 预览。

来自 `/Users/...`、`file://...` 或音乐软件目录的文件，需要先通过中文导入面板复制到这里；不要直接把本地绝对路径填到 Studio 的「音乐文件」里。

如果手动填写路径，打开 `src/Root.tsx`，在「音乐播放器」composition 的 `defaultProps` 里填写：

- `"封面图": "media/cover.jpg"`
- `"背景图": "media/background.jpg"`
- `"背景视频": "media/background.mp4"`
- `"音乐文件": "media/song.mp3"`
- `"歌词文件": "media/lyrics.lrc"`
