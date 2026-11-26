# CardDict 卡片词典

CardDict 是一款干净、离线、无广告、无短视频、无遥测的卡片式英文词典桌面应用。它专注于快速查词、同屏对照与生词整理，是一个独立开源项目，与任何词典出版商均无隶属、赞助或背书关系。

> **发布范围**：本仓库只公开源代码和文档，不发布预编译安装包。`dist/`、词典数据、本地发音扩展均被 `.gitignore` 排除；本地构建的安装包请自行保留，不要上传到 GitHub。

## 功能

- **卡片式界面**：单词、词性、音标、释义、例句与词形变化以卡片呈现，信息密度高且易于扫读。
- **即时预测**：输入时实时给出候选词，支持 `↑` / `↓` / `Enter` 键选择，`Ctrl+K` / `Ctrl+F` 聚焦搜索框。
- **多词典同屏对照**：Collins、Oxford、中文与 WordNet 标签页，可快速切换查看。
- **词条详情**：音标、发音按钮、词形变化、Collins 星级、相关词与例句；收藏操作支持撤销。
- **每日一词**：按日期从内置常用词表选取单词，展示 Collins 与中文释义。
- **生词本**：本地 JSON 持久化，支持筛选、搜索、标记已掌握、移除后撤销，以及导入 / 导出。
- **最近查询**：自动保留最近 80 条查询记录，可一键清理。
- **主题与阅读设置**：浅色 / 深色 / 跟随系统主题，字号，例句开关，搜索建议中文释义开关，数据源状态，发音来源选择。
- **桌面 + 局域网双端**：桌面端基于 Electron；内置局域网 HTTP 服务，手机 / 平板浏览器也能查词，并与桌面共享同一个生词本。
- **离线优先**：词典查询完全在本地完成，不依赖网络服务；默认发音使用系统语音合成。
- **无广告 / 无短视频 / 无遥测**。

## 架构速览

```text
Electron 桌面窗口 ─┐
                   ├─→ Vue 3 SPA ─→ 同源 REST /api ─→ Node HTTP 服务 ─→ core
手机 / 平板浏览器 ─┘                                      │              │
                                                          └→ 静态前端     └→ 本地词典与 JSON 数据
```

- **无 Electron IPC**：主进程只负责启动 HTTP 服务和窗口；渲染进程和局域网浏览器都通过 `/api` 访问同一套核心。
- **桌面与移动端同源**：局域网客户端访问的也是同一个服务、同一份生词本和设置。
- **核心与 Electron 解耦**：`src/core/`、`src/server/` 不依赖 Electron API，可单独运行 `npm run server`。
- 详细文件职责、调用链和 API 见 **[SOURCE_MAP.md](SOURCE_MAP.md)**。

## 源码导航

| 路径 | 作用 |
| --- | --- |
| `src/main/main.js` | Electron 主进程：单实例、启动局域网服务、创建安全窗口 |
| `src/server/index.js` | HTTP 服务、REST API、静态文件、局域网地址发现 |
| `src/core/` | `.dat` 解析、词典查询、牛津数据包、生词本 / 设置存储 |
| `src/renderer/` | Vue 3 + Vite 前端、组件、Pinia store、发音来源插座 |
| `scripts/` | 开发、独立服务与语法检查脚本 |
| `test/` | 解析器验证；数据缺失时自动跳过 |
| `tools/` | `.dat` 读取、数据包构建与 QA 辅助工具 |
| `resources/` | 本地词典数据占位；真实数据不提交 |
| `.github/workflows/ci.yml` | CI：语法检查、前端构建与解析器测试 |

## 数据准备（重要）

本仓库**不包含任何专有词典数据**。要获得完整的查词体验，请自行准备数据并放入 `resources/dicts/`，文件名需与下表一致：

| 文件 | 内容 |
| --- | --- |
| `collins.dat` | Collins 英英词典 |
| `enzh-CN.dat` | 英汉 / 汉英词典 |
| `ee.dat` | WordNet 词义数据 |
| `oxford_advance.dat` | 牛津高阶词典 |
| `newoxford.dat` | 新牛津词典 |

可选：将牛津双解补充数据包放入 `resources/oxford/`，命名为 `oxford.json` 或 `oxford.json.gz`。

数据缺失时，对应词典会显示空状态，应用不会崩溃；已放置的其他数据源仍可正常使用。`.dat` 文件采用旧版离线词典容器格式，解析说明见 [`PARSER_SPEC.md`](PARSER_SPEC.md)。

**这些数据不会随仓库分发，也不应提交到 Git。** 请仅用于个人离线查询与学习，并自行确保数据来源与使用方式合法。

## 快速开始

要求：Node.js 20+、npm。主要目标平台为 Windows 10/11。

```bash
npm install
npm run dev
```

`npm run dev` 会同时启动 Vite 开发服务器、本地 API 服务和 Electron 窗口，支持热更新。

## 运行方式

| 命令 | 启动内容 | 适用场景 |
| --- | --- | --- |
| `npm run dev` | Vite + API + Electron | 日常开发 |
| `npm start` | 构建前端 + Electron | 本地生产运行 |
| `npm run build:renderer` 后 `npm run server` | 仅 HTTP 服务 | 局域网 / 手机访问，不启动 Electron |

## 局域网与移动端

- 默认监听 `0.0.0.0:8765`，启动后在「设置 → 局域网访问」中查看当前可用地址，手机与电脑连接同一网络即可打开。
- 移动端使用同一个 Vue 应用，布局自动切换为底部导航与单列卡片；生词本、设置和查询历史与桌面共用同一份本地数据。
- 修改端口：设置环境变量 `CARDDICT_PORT`；修改数据目录：设置 `CARDDICT_DATA_DIR`。
- **该服务未启用登录验证**：同一局域网内的设备都能访问词典、生词本和设置。请仅在可信网络中使用，并避免直接暴露到公网。Windows 首次运行可能弹出防火墙提示，请按需允许专用网络访问。
- 如同时运行桌面端和独立 `npm run server`，请避免让两个进程同时写入同一数据目录；单进程服务内的多设备访问是共享的。

## 发音来源

默认使用操作系统语音合成（Web Speech API），不请求远程音频接口。应用提供可扩展的发音来源插座：

- 接口说明：[`src/renderer/src/tts/README.md`](src/renderer/src/tts/README.md)
- 默认实现：`src/renderer/src/tts/providers/system.js`
- 本地扩展：`src/renderer/src/tts/local/` 下的 `.js` 文件会被 Vite 自动加载，并由 `.gitignore` 排除，不会进入公开仓库。

在「设置 → 发音来源」中切换可用来源；不可用时自动回退系统语音。

## 检查、测试与构建

```bash
npm run check            # JavaScript 语法检查，不需要词典数据
npm test                 # 解析器验证，使用本地数据；缺失时跳过
npm run build:renderer   # Vue 生产构建
```

`npm run check` 会递归检查 `src/`、`test/`、`tools/`、`scripts/` 下的 JavaScript 文件。`npm test` 在数据存在时运行完整解析验证，数据缺失时会打印提示并以退出码 0 跳过，因此干净克隆和 CI 都能通过。CI 还会执行渲染进程生产构建。

### 本地构建安装包（不发布）

```bash
npm run dist
```

产物输出到 `dist/`，NSIS 安装包名形如 `CardDict-Setup-<version>.exe`。electron-builder 会把 `resources/dicts/`、`resources/oxford/` 中的本地数据复制到安装目录，因此**本地安装包会包含你放置的词典数据和本地发音扩展**。

**不要公开分发该安装包，也不要将 `dist/` 或数据文件提交到仓库。** GitHub 上只发布源代码；如需分发给他人，请先自行解决词典数据授权问题。

## 文档

| 文档 | 内容 |
| --- | --- |
| [`SOURCE_MAP.md`](SOURCE_MAP.md) | 源码地图：目录、启动链路、数据流、API、扩展点 |
| [`PARSER_SPEC.md`](PARSER_SPEC.md) | 旧版 `.dat` 容器格式与解析说明 |
| [`src/renderer/src/tts/README.md`](src/renderer/src/tts/README.md) | 发音来源扩展接口 |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 贡献约定、数据政策与检查命令 |
| [`NOTICE.md`](NOTICE.md) | 第三方数据与许可证说明 |

## 推送到 GitHub（仅源码）

```bash
git init
git add .
git status --short
git status --ignored --short   # 确认词典数据、安装包、本地发音扩展均被忽略
git commit -m "Initial CardDict source release"
git branch -M main
git remote add origin https://github.com/<your-name>/<repo>.git
git push -u origin main
```

`node_modules/`、`dist/`、`src/renderer/dist/`、词典数据、牛津数据包、APK、本地发音扩展与工具缓存均已被 `.gitignore` 排除；`package-lock.json` 需要保留并提交。推送前请再次确认没有误加入数据文件、安装包或本地专用实现。

如果创建 GitHub Release，请只发布源码标签，不要上传 `dist/` 中的安装包。

## 许可证与数据政策

- **应用代码**采用 MIT 许可证，见 [`LICENSE`](LICENSE)。
- **词典内容不属于 MIT 授权范围**。Collins、Oxford、英汉 / 汉英释义及可选牛津数据包等均为第三方专有内容，仓库不包含这些数据；使用者需自行合法获取，仅限个人离线查询与学习，不得再分发或用于商业用途。
- **WordNet** 数据遵循 Princeton WordNet License；如自行获取，请同时遵守其许可证条款。
- 本项目为独立开源项目，与 Collins、Oxford 等词典的出版方及其他数据提供方均无隶属或背书关系。词典名称与商标归各自权利人所有。
- 因使用第三方数据产生的合规责任由使用者自行承担。