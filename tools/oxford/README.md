# tools/oxford

维护者工具，用于生成可选的牛津双解补充数据包 `resources/oxford/oxford.json.gz`。该数据包不是运行必需；缺失时应用会回退到完整的牛津 `.dat` 数据源，并在界面中显示状态。

典型流程：

1. 准备词表与页面缓存（见 `parse_wordlist.py`、`fetch_pages.py`；缓存目录 `tools/oxford/cache/` 不提交）。
2. 使用 `build_pack.py` 解析缓存页面，写出 `resources/oxford/oxford.json.gz` 与清单文件。
3. 如需单条在线回退数据，可使用 `fetch_online.py`；该脚本仅抓取 HTML，不下载音频。

这些脚本仅用于个人学习与研究。运行前请阅读并遵守数据来源网站的条款与 robots 规则；生成的数据包不得公开分发或提交到仓库。
