# 贡献指南

感谢参与 CardDict。提交前请阅读以下约定。

## 数据不进入仓库

本仓库不包含任何词典数据。请勿提交 `resources/dicts/`、`resources/oxford/` 下的数据文件，也不要提交安装包、APK、截图或其他二进制文件。词典内容不属于 MIT 许可证，贡献者不得以本项目名义分发数据。

## 架构约定

完整源码目录、启动链路、数据流与 API 映射见 [`SOURCE_MAP.md`](SOURCE_MAP.md)。

- 渲染进程：Vue 3 + Vite + Pinia + Vue Router（Hash 路由）。
- `src/core/` 与 `src/server/` 不得依赖 Electron API；桌面端和独立局域网服务共用同一套核心。
- 渲染进程通过同源 REST API `/api` 访问数据；不要恢复 Electron IPC / `window.carddict` / preload。
- 默认发音使用系统 Web Speech API；可选本地发音来源放在 `src/renderer/src/tts/local/`，该目录下的 `.js` 默认被 `.gitignore` 排除。
- 不引入广告、跟踪、遥测或远程脚本；不要在公开代码中加入厂商品牌或未授权的在线内容。
- 局域网服务默认无登录验证，仅面向可信局域网；相关变更需同步安全说明。

## 开发与检查

环境：Node.js 20+。

```bash
npm install
npm run dev        # Vite + API + Electron
npm run server     # 仅局域网服务
npm run check      # 语法检查，无需数据
npm run build:renderer
npm test           # 解析器验证；数据缺失时自动跳过并以 0 退出
```

`npm run check` 会检查 `src/`、`test/`、`tools/`、`scripts/` 下的 JavaScript 语法。`npm test` 只在 `resources/dicts/` 中存在所需数据时执行完整验证；在干净克隆或 CI 中跳过属于预期行为。修改解析器或数据加载逻辑时，同步更新 `PARSER_SPEC.md`。

## Pull Request

- 一个 PR 聚焦一个主题，说明动机、行为变化与验证方式。
- 提交前运行 `npm run check`；有本地数据时再运行 `npm test` 与 `npm run build:renderer`。
- 不提交 `node_modules/`、`dist/`、词典数据、缓存、本地发音扩展或任何二进制文件。
- 不添加厂商品牌、推广链接或与功能无关的素材。
- 维护者可能会要求补充测试或拆分过大的改动。
