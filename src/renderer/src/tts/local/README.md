# 本地 TTS provider（不提交）

把本地专用发音实现放在本目录，文件名以 `.js` 结尾，格式见上一级 `README.md`。

本目录中的 `.js` 文件默认由 `.gitignore` 排除，不会上传到公开仓库；本地构建会通过 Vite 的 `import.meta.glob` 自动加载。
