# tools/dict

维护者工具，用于检查旧版离线 `.dat` 词典文件。应用运行时不依赖本目录；实际解析器位于 `src/main/dat-parser.js`。

- `dat_reader.py`：独立的 Python 读取器与命令行工具，可查看头部 / 分段信息、查词、前缀建议和导出词表。
- 格式说明：`../../PARSER_SPEC.md`。

示例：

```bash
python tools/dict/dat_reader.py info resources/dicts/collins.dat
python tools/dict/dat_reader.py lookup resources/dicts/collins.dat hello
python tools/dict/dat_reader.py suggest resources/dicts/collins.dat hel 10
```

请勿提交词典数据、导出词表或缓存文件。
