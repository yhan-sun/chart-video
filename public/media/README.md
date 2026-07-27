# 素材导入

把用户导入的播放器素材放在这里，例如：

- `cover.jpg`
- `background.jpg`
- `background.mp4`
- `song.mp3`
- `lyrics.lrc`
- `example-lyrics.lrc` 是示例歌词文件，可以复制后改成自己的歌词。

推荐打开中文素材导入面板操作：

```console
npm run assets
```

然后访问 `http://localhost:5174`，可以选择文件、拖入文件、选择整个文件夹，也可以一键打开当前素材文件夹。

如果手动填写路径，打开 `src/playerConfig.ts` 或 `src/playerAssets.ts`：

- `coverSrc: "media/cover.jpg"`
- `backgroundSrc: "media/background.jpg"`
- `backgroundVideoSrc: "media/background.mp4"`
- `audioSrc: "media/song.mp3"`
- `lyricsSrc: "media/lyrics.lrc"`
