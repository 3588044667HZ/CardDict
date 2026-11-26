# 可选牛津数据包（本地）

将可选的牛津双解补充数据放在本目录，文件名使用 `oxford.json` 或 `oxford.json.gz`。应用会自动检测并异步加载；缺失或加载失败时不会崩溃，牛津标签页会回退到 `resources/dicts/oxford_advance.dat` 与 `newoxford.dat`，并显示相应状态。

本仓库不包含该数据包，也不会提交本目录中的任何数据文件。请仅用于个人离线学习，并确保数据来源合法；不要公开分发。构建方式见 `tools/oxford/README.md`。
