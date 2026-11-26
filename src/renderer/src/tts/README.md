# TTS 发音来源插座

应用默认使用操作系统语音合成（`providers/system.js`）。如需扩展发音来源，可以在本目录的 `local/` 子目录放置本地 provider 实现：

```js
// local/example.js
export default {
  id: 'example',
  label: '示例来源',
  description: '可选发音来源',
  speak(word, { accent } = {}) {
    // accent: 'uk' | 'us'
    // 返回 Promise 或 undefined
  },
  cancel() {}
};
```

`src/renderer/src/tts/index.js` 会通过 `import.meta.glob('./local/*.js')` 自动加载这些文件。`local/*.js` 默认被 `.gitignore` 忽略，不会进入开源仓库；构建时如果存在，会一起打包到本地应用。

要求：
- 提供唯一 `id`、展示用 `label`，以及 `speak(text, options)` / `cancel()`。
- 不要引入脚本注入、遥测或广告；远程音频来源应由使用者自行判断是否可用。
- 发布到 GitHub 前确认 `local/` 中只有可公开的占位文件，没有专有实现或未授权素材。
