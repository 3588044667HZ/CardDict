# CardDict 源码地图

这份文档面向第一次阅读代码的贡献者，说明目录职责、启动链路、请求路径和扩展点。所有路径均相对仓库根目录。

CardDict 的公开仓库**只包含源代码、文档和工具**，不包含词典数据，也不发布预编译安装包。完整的数据政策见 [`README.md`](README.md) 与 [`NOTICE.md`](NOTICE.md)。

## 1. 架构总览

```text
┌─────────────────────┐          ┌─────────────────────┐
│ Electron 桌面窗口    │          │ 手机 / 平板浏览器    │
│ BrowserWindow       │          │ http://LAN:8765     │
└──────────┬──────────┘          └──────────┬──────────┘
           │ http://127.0.0.1:8765           │
           └────────────────┬────────────────┘
                            ▼
                 ┌─────────────────────┐
                 │ src/server          │
                 │ HTTP + REST + 静态  │
                 └──────────┬──────────┘
                            │
          ┌─────────────────┼─────────────────┐
          ▼                 ▼                 ▼
  DictionaryService     DataStore       renderer/dist
  DatDictionary         settings.json   Vue 构建产物
  OxfordSource          wordbook.json
                        history.json
```

关键原则：

- **无 IPC**：桌面窗口不通过 preload / `window.carddict` 访问 Node，而是加载本地 HTTP 页面，通过同源 `/api` 访问数据。
- **一套核心**：Electron 桌面端、局域网浏览器和独立 `npm run server` 共享 `src/core` 与 `src/server`。
- **离线优先**：查询只读取本地词典文件；默认发音使用浏览器 / 操作系统语音合成。
- **静态前端 + API**：Vue 构建产物由同一个 HTTP 服务提供，Hash 路由不需要额外的服务端路由配置。

## 2. 运行模式

| 模式 | 启动入口 | 进程与端口 | 说明 |
| --- | --- | --- | --- |
| 开发 | `npm run dev` → `scripts/dev.js` | API `8765` + Vite `5173` + Electron | Vite 热更新，`/api` 代理到 API |
| 本地生产 | `npm start` → `electron .` | API `8765` + 窗口 | 先构建 `src/renderer/dist`，窗口加载本地 HTTP 页面 |
| 独立局域网服务 | `npm run server` → `scripts/server.js` | API `8765` | 不启动 Electron；需要先构建前端 |
| 打包运行 | `CardDict.exe` | API `8765` + 窗口 | 安装包包含本地数据与本地扩展，仅限本地使用 |
| CI | `.github/workflows/ci.yml` | 无服务 | 语法检查、前端构建、解析器测试 |

## 3. 启动链路

### 3.1 Electron 桌面端

1. `src/main/main.js` 获取单实例锁；第二个实例只聚焦已有窗口。
2. `resolvePaths()` 根据 `app.isPackaged` 选择开发目录或安装目录：
   - 词典：`resources/dicts`（打包后为 `process.resourcesPath/dicts`）
   - 牛津数据包：`resources/oxford`（打包后为 `process.resourcesPath/oxford`）
   - 前端：`src/renderer/dist`（打包后为 `process.resourcesPath/renderer`）
   - 许可证：应用目录下的 `LICENSE`
3. `createServer()` 创建 HTTP 服务；`server.start()` 监听 `0.0.0.0:8765`，同时构造 `DataStore` 与 `DictionaryService`。
4. `BrowserWindow.loadURL('http://127.0.0.1:8765/')` 加载生产前端；开发模式则加载 `CARDDICT_DEV_SERVER_URL`。
5. 延迟预热常用词典和牛津数据包，减少首次查询延迟。
6. 窗口关闭时停止 HTTP 服务；`will-quit` 中等待服务退出。

### 3.2 开发模式

`scripts/dev.js`：

1. 先启动 API（`src/server/index.js`）。
2. 再启动 Vite（`vite.config.mjs`），Vite 将 `/api` 代理到 `127.0.0.1:8765`。
3. 通过 `CARDDICT_DEV_SERVER_URL` 让 Electron 加载 Vite 地址。
4. 捕获退出信号，依次关闭 Electron、Vite 和 API。

### 3.3 浏览器 / 局域网模式

`scripts/server.js` 直接创建 `src/server` 服务，浏览器访问 `http://127.0.0.1:8765/` 或设置页显示的局域网地址。移动端和桌面端使用同一套 Vue 代码、同一份 JSON 数据。

### 3.4 请求链路

```text
Topbar 搜索框
  → api.suggest()                  GET /api/suggest?q=...
  → 选择候选词或直接提交
  → 路由 /word/:word
  → word store lookup()
  → api.searchWord()               GET /api/word/:word
  → server buildDetail()
  → DictionaryService
      ├─ DatDictionary（Collins / 中文 / WordNet）
      └─ OxfordSource（牛津数据包）
  → JSON detail
  → WordHeader + SourceTabs + EntryContent 渲染
```

生词本、设置和历史走各自的 REST 接口，最终由 `DataStore` 原子写入用户数据目录。

## 4. 目录与文件职责

### 4.1 `src/core/`：与 Electron 无关的核心

| 文件 | 主要导出 / 入口 | 职责 |
| --- | --- | --- |
| `src/core/dat-parser.js` | `DatDictionary`、`LRUCache`、`normalizeWord` | 旧版 `.dat` 容器解析：头部、XOR、zlib、分段索引、词条读取、查找与建议 |
| `src/core/dictionary-service.js` | `DictionaryService`、`SOURCE_META`、`DAILY_WORDS` | 聚合四个词典来源；数据源状态、查询、建议、详情、每日一词、预热 |
| `src/core/oxford.js` | `OxfordSource` | 扫描并懒加载 `oxford.json` / `oxford.json.gz`，提供牛津数据和状态 |
| `src/core/store.js` | `DataStore` | `settings.json`、`wordbook.json`、`history.json` 的读取、校验、原子写入和损坏备份 |

`src/core` 不依赖 Electron，可被 `scripts/server.js` 直接使用。

### 4.2 `src/server/`：HTTP 与 API

`src/server/index.js` 的 `createServer(options)` 接受：

- `name`、`version`
- `port`（默认 `8765`）
- `host`（默认 `0.0.0.0`）
- `rendererDir`
- `dictDir`、`oxfordDir`
- `dataDir`
- `licensePath`
- `isPackaged`、`electron`、`chrome`（用于设置页信息）

服务职责：

- 解析 JSON 请求体，限制为 5 MB。
- 提供 `/api/*` 路由。
- 提供构建后的静态前端；非文件路径回退到 `index.html`，支持 Hash 路由。
- 防止静态目录穿越。
- 汇总局域网 IPv4 地址（只显示私有 / CGNAT 地址，优先 `192.168.*`）。
- 通过 `publicSources()` 输出文件名，而不是服务器绝对路径。
- 无身份验证；返回 `auth: false` 和明确的安全提示。

### 4.3 `src/main/`：Electron 主进程

`src/main/main.js` 只做桌面壳层工作：

- 单实例锁与窗口聚焦。
- 启动 / 停止 HTTP 服务。
- 创建 `BrowserWindow`，启用 `contextIsolation`、`sandbox`，禁用 Node 集成。
- 禁止新窗口、外部导航、`<webview>` 和权限请求。
- 加载本地服务地址；开发模式加载 Vite 地址。
- 没有 preload 文件，没有 IPC handler。

### 4.4 `src/renderer/`：Vue 3 前端

| 文件 / 目录 | 职责 |
| --- | --- |
| `src/renderer/index.html` | HTML 入口、Viewport、生产 CSP、`#app` |
| `src/renderer/styles.css` | 全部样式、主题变量、桌面 / 移动端响应式布局 |
| `src/renderer/src/main.js` | 创建 Vue、Pinia、Router 并挂载 |
| `src/renderer/src/App.vue` | 应用外壳、启动初始化、路由标题、全局弹窗 / Toast |
| `src/renderer/src/router.js` | Hash 路由：`/`、`/word/:word`、`/wordbook`、`/settings` |
| `src/renderer/src/api.js` | 同源 REST 客户端；所有请求都走 `fetch`，没有 IPC |
| `src/renderer/src/views/` | 四个页面：首页、词条、生词本、设置 |
| `src/renderer/src/components/` | 搜索、卡片、词条、来源、弹窗、Toast 等 UI |
| `src/renderer/src/stores/` | Pinia 状态与动作 |
| `src/renderer/src/composables/` | 导航和 TTS 组合式逻辑 |
| `src/renderer/src/lib/` | 来源 UI 元数据、词性标签、HTML 安全渲染与词条渲染函数 |
| `src/renderer/src/tts/` | 发音来源插座、系统语音、默认被忽略的本地扩展 |

#### 页面

| 页面 | 主要数据来源 | 说明 |
| --- | --- | --- |
| `views/HomeView.vue` | `home` store → `/api/home` | 每日一词、来源卡片、最近查询、生词本统计 |
| `views/WordView.vue` | `word` store → `/api/word/:word` | 词头、音标、来源标签页、释义、收藏与历史 |
| `views/WordbookView.vue` | `wordbook` store → `/api/wordbook` | 统计、筛选、已掌握、移除、撤销、导入 / 导出 |
| `views/SettingsView.vue` | `settings`、`sources` store | 主题、字号、例句、建议、数据源、局域网、发音来源 |

#### 组件

| 组件 | 职责 |
| --- | --- |
| `Topbar.vue` | 全局搜索、候选词下拉、键盘焦点与快捷键 |
| `Sidebar.vue` | 桌面侧栏 / 移动端导航 |
| `WordHeader.vue` | 词头、音标、发音、词形、收藏 |
| `SourceTabs.vue` | 词条页词典来源标签 |
| `EntryContent.vue` | 按来源分发词条 HTML 渲染 |
| `SourceTile.vue` | 首页来源状态卡片 |
| `SourceRow.vue` | 设置页来源状态行 |
| `AudioButton.vue` | 发音按钮，调用 `useTts` |
| `WordbookImportButton.vue` | 选择 JSON 并导入生词本 |
| `EmptyState.vue` | 空状态 / 加载失败占位 |
| `Icon.vue` | 内联 SVG 图标 |
| `ModalHost.vue` / `ToastHost.vue` | 全局确认弹窗、许可证弹窗、Toast / 撤销 |

#### Pinia stores

| Store | 职责 |
| --- | --- |
| `stores/settings.js` | 主题、字号、例句、建议中文、发音来源；启动加载与持久化 |
| `stores/sources.js` | 来源列表、轮询刷新、按 id 查询、启动订阅 / 清理 |
| `stores/word.js` | 查询词条、选择默认 / 手动来源标签 |
| `stores/home.js` | 首页数据、每日一词、最近查询、清理历史 |
| `stores/wordbook.js` | 生词列表、统计、添加 / 移除 / 恢复 / 已掌握 / 导入 / 导出 |
| `stores/search.js` | 全局搜索框聚焦请求 |
| `stores/navigation.js` | 从词条页返回上一页的标签与目标 |
| `stores/modal.js` / `stores/toast.js` | 全局 UI 状态 |

#### 组合式函数与渲染函数

| 文件 | 职责 |
| --- | --- |
| `composables/useTts.js` | 读取设置中的来源，调用对应 provider，失败回退系统语音 |
| `composables/useAppNavigation.js` | 打开词条页、页面导航与搜索框聚焦 |
| `lib/core.js` | `SOURCE_UI`、词性标签、图标路径、安全的文本 / HTML 辅助函数 |
| `lib/entry-html.js` | Collins、Oxford、中文、WordNet 词条结构到 HTML 的渲染 |

#### 发音来源

| 文件 | 职责 |
| --- | --- |
| `tts/index.js` | 注册系统 provider，自动加载 `tts/local/*.js`，提供列表和查找 |
| `tts/providers/system.js` | Web Speech API 系统语音实现 |
| `tts/README.md` | provider 接口与本地扩展约定 |
| `tts/local/README.md` | 本地扩展占位说明；该目录下的 `.js` 被 `.gitignore` 排除 |

`tts/local/*.js` 不进入公开仓库；公开构建应只包含系统语音和通用插座。

### 4.5 构建、测试与工具

| 文件 | 职责 |
| --- | --- |
| `vite.config.mjs` | Vue 插件、开发 CSP、`/api` 代理、构建输出 `src/renderer/dist` |
| `electron-builder.yml` | Windows NSIS 配置、asar、`files` 与 `extraResources` |
| `scripts/dev.js` | API + Vite + Electron 开发编排 |
| `scripts/server.js` | 独立 HTTP 服务 |
| `scripts/check.js` | 对 `src/`、`test/`、`tools/`、`scripts/` 的 `.js` 做语法检查 |
| `test/parser.test.js` | 使用本地数据验证 `.dat` 解析；数据缺失时跳过 |
| `tools/` | `.dat` 读取、牛津数据包构建、QA / 截图辅助；不参与运行时 |
| `resources/dicts/` | 本地词典数据占位；真实数据不提交 |
| `resources/oxford/` | 可选牛津数据包占位；真实数据不提交 |
| `.github/workflows/ci.yml` | 安装依赖、语法检查、前端构建、解析器测试 |

## 5. REST API 地图

所有接口均为同源请求，返回 JSON（导出接口除外）。服务默认监听 `0.0.0.0:8765`，**没有登录验证**。

| 方法与路径 | 作用 |
| --- | --- |
| `GET /api/health` | 健康检查；返回名称、版本、端口、`auth: false` |
| `GET /api/app-info` | 应用名称、版本、平台、Chromium / Electron 版本与服务状态 |
| `GET /api/server-info` | 服务端信息与局域网状态 |
| `GET /api/sources` | 数据源状态列表 |
| `POST /api/sources/refresh` | 重新扫描数据源 |
| `GET /api/home` | 首页数据：每日一词、来源状态、最近查询、生词统计 |
| `GET /api/random-word` | 随机词 |
| `GET /api/suggest?q=...` | 搜索建议（最多 80 字符） |
| `GET /api/word/:word` | 词条详情 |
| `GET /api/wordbook` | 生词列表与统计 |
| `POST /api/wordbook` | 添加生词，body `{ word, gloss }` |
| `DELETE /api/wordbook/:word` | 移除生词 |
| `POST /api/wordbook/:word/learned` | 设置已掌握，body `{ learned }` |
| `POST /api/wordbook/restore` | 恢复刚移除的生词 |
| `POST /api/wordbook/import` | 批量导入，body `{ words }`，上限 20,000 条 |
| `GET /api/wordbook/export` | 下载生词本 JSON |
| `GET /api/history` | 最近查询（最多 80 条） |
| `DELETE /api/history` | 清空最近查询 |
| `GET /api/settings` | 读取设置 |
| `PATCH /api/settings` | 更新设置，body 可直接是 patch 或 `{ patch }` |
| `GET /api/license` | 读取应用许可证文本 |

静态前端由 `/*` 提供；前端路由使用 Hash，未知路径回退到 `index.html`。

数据源状态示例：

```json
{
  "id": "oxford",
  "name": "牛津",
  "nameEn": "Oxford",
  "fileName": "oxford_advance.dat",
  "available": true,
  "count": 135682,
  "layers": [
    { "id": "oxfordAdvance", "fileName": "oxford_advance.dat" },
    { "id": "newoxford", "fileName": "newoxford.dat" },
    { "id": "oxfordPack", "fileName": "oxford.json.gz" }
  ]
}
```

状态对象只暴露 `fileName`，不返回服务器绝对路径。

## 6. 数据模型与文件

### 6.1 词典数据

| 文件 | 来源 id | 解析方式 |
| --- | --- | --- |
| `resources/dicts/collins.dat` | `collins` | `DatDictionary` |
| `resources/dicts/enzh-CN.dat` | `enzh` | `DatDictionary` |
| `resources/dicts/ee.dat` | `wordnet` | `DatDictionary` |
| `resources/dicts/oxford_advance.dat` | `oxfordAdvance` | `DatDictionary` |
| `resources/dicts/newoxford.dat` | `newoxford` | `DatDictionary` |
| `resources/oxford/oxford.json[.gz]` | `oxfordPack` | `OxfordSource` |

`.dat` 的头部、XOR、zlib、分段索引和变体格式见 [`PARSER_SPEC.md`](PARSER_SPEC.md)。

### 6.2 用户数据

`DataStore` 在数据目录中创建：

| 文件 | 内容 |
| --- | --- |
| `settings.json` | `theme`（`system` / `light` / `dark`）、`fontSize`（`small` / `medium` / `large`）、`suggestionsZh`、`showExamples`、`ttsProvider` |
| `wordbook.json` | `{ version: 1, words: [{ word, gloss, addedAt, learnedAt }] }` |
| `history.json` | `{ version: 1, items: [{ word, at }] }`，最多 80 条 |

写入采用临时文件 + rename 的原子写入；读取损坏文件时会重命名为 `.corrupt-<时间戳>` 并回退默认值。

### 6.3 查询详情

`GET /api/word/:word` 返回的主要字段：

```js
{
  query,
  word,                 // 实际匹配词
  found,
  foundSources: [],
  sources: { collins, oxford, enzh, wordnet },
  pos: [],
  phonetics: { uk, us, collins, wordnet },
  wordForms: [],
  seeAlso: [],
  stars: [],
  gloss,
  saved,
  related: []
}
```

`buildDetail()` 只在找到词条时记录历史；首页每日一词使用 `recordHistory: false` 的查询选项，随机词只返回词条字符串。

## 7. 配置、路径与安全

### 7.1 环境变量

| 变量 | 作用 | 默认 |
| --- | --- | --- |
| `CARDDICT_PORT` | HTTP 端口 | `8765` |
| `CARDDICT_DATA_DIR` | 独立服务的数据目录 | 各平台用户配置目录下的 `CardDict` |
| `CARDDICT_DEV_SERVER_URL` | 开发模式 Vite 地址，仅内部使用 | 无 |

桌面端默认将数据写到 Electron `userData`；独立服务在 Windows 使用 `%APPDATA%/CardDict`，macOS 使用 `~/Library/Application Support/CardDict`，其他平台使用 `~/.config/CardDict`。

### 7.2 安全边界

- API **没有认证**，只适合可信局域网；设置页和标准输出都会显示警告。
- 不要将 `8765` 端口直接暴露到公网；如需远程访问，应自行增加反向代理、认证和 TLS。
- 静态文件服务做了目录包含检查，阻止路径穿越。
- 请求体上限 5 MB；生词导入上限 20,000 条。
- Electron 启用 `contextIsolation`、`sandbox`，禁用 Node 集成、权限请求、新窗口、外部导航和 webview。
- 生产 CSP 禁止对象、表单提交和外来脚本；`media-src` 允许扩展发音来源所需的音频地址。
- 源状态 API 不返回绝对路径，只返回文件名。

### 7.3 公开仓库边界

以下内容由 `.gitignore` 排除，不应进入公开仓库：

- `resources/dicts/`、`resources/oxford/` 中的真实数据
- `dist/`、`src/renderer/dist/`
- `*.apk`、`*.log`
- `src/renderer/src/tts/local/*.js`
- `node_modules/`、缓存、`.opencode/`、`.idea/`

**GitHub 只发布源码和文档，不发布安装包。** 本地 `npm run dist` 生成的安装包包含词典数据和本地发音扩展，请自行保留。

## 8. 扩展点

| 需求 | 建议修改位置 |
| --- | --- |
| 新增页面 | `src/renderer/src/views/`、`router.js`、`Sidebar.vue` |
| 新增全局状态 | `src/renderer/src/stores/`，按现有 setup store 风格 |
| 新增 API | `src/server/index.js` → `src/renderer/src/api.js` → store → view |
| 新增词典数据源 | `src/core/dat-parser.js` 或 `oxford.js`、`dictionary-service.js` 的 `SOURCE_META` / 查询逻辑、来源状态 UI、`PARSER_SPEC.md` |
| 新增发音来源 | 实现 `src/renderer/src/tts/README.md` 中的 provider 接口；公开实现放 `tts/providers/`，本地私有实现放 `tts/local/`（被忽略） |
| 修改词条渲染 | `src/renderer/src/lib/entry-html.js` 与 `EntryContent.vue` |
| 修改主题 / 响应式 | `src/renderer/styles.css`；主题通过 `data-theme`，字号通过 `data-size` |
| 修改数据格式 | `src/core/store.js`，同步迁移与测试 |
| 修改 `.dat` 解析 | `src/core/dat-parser.js`，同步更新 `PARSER_SPEC.md` 与 `test/parser.test.js` |

添加 API 时请保持：同源、JSON、无绝对路径泄露、错误信息可读，并评估是否需要更新 `App.vue` 的初始化流程或来源轮询。

## 9. 验证路径

```bash
npm run check            # JavaScript 语法检查，无数据也可运行
npm run build:renderer   # Vue 生产构建
npm test                 # .dat 解析验证；数据缺失时跳过
```

- `npm run check` 覆盖 `src/`、`test/`、`tools/`、`scripts/` 下的 `.js`；`.vue` 由 Vite 构建覆盖。
- `npm test` 依赖本地词典文件和固定词条数量；干净克隆会打印缺失文件并成功退出。
- CI 执行 `npm ci --ignore-scripts`、`npm run check`、`npm run build:renderer`、`npm test`。
- 手动验收建议：桌面启动 → 搜索 → 切换四个来源 → 收藏 / 撤销 → 生词本导入导出 → 设置主题 / 字号 → 设置页局域网地址 → 手机浏览器查词 → 发音来源切换。

## 10. 已知约束

- 主要打包目标为 Windows 10/11 x64；局域网和开发模式也可以在支持 Node 的系统上运行。
- 局域网服务是明文 HTTP，无认证；仅限可信网络。
- 前端使用 Hash 路由，静态服务回退到 `index.html`。
- 仓库不附带词典数据；没有数据时应用仍可启动，但词条和来源会显示空状态。
- 不要同时运行多个进程写同一个数据目录；单进程服务内的多设备访问是设计支持的。
- 公开构建只应包含系统发音来源；本地扩展和专有数据只用于个人本地构建。
