"""Reader and CLI for legacy offline .dat dictionaries.

See PARSER_SPEC.md at the repository root for the on-disk format.
"""
from __future__ import annotations

import argparse
import bisect
import hashlib
import json
import struct
import sys
import zlib
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator


class DatReaderError(Exception):
    """Raised when a dictionary file is missing, corrupt or unsupported."""


@dataclass(frozen=True)
class Section:
    key: str
    index_offset: int
    index_count: int
    index_size: int
    data_offset: int
    data_size: int


class DatReader:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        try:
            self._raw = self.path.read_bytes()
        except OSError as exc:
            raise DatReaderError(f"cannot read {self.path}: {exc}") from exc
        self._sections: list[Section] = []
        self._section_keys_lower: list[str] = []
        self._index_cache: dict[int, tuple[list[str], list[int], list[str]]] = {}
        self._data_cache: dict[int, bytes] = {}
        self._parse_header()

    def _parse_header(self) -> None:
        raw = self._raw
        if len(raw) < 17:
            raise DatReaderError("file is too small to be a legacy .dat")

        self.type, self.id = struct.unpack_from("<QQ", raw, 0)
        pos = 16

        title_len = struct.unpack_from("<b", raw, pos)[0]
        pos += 1
        if title_len < 0:
            raise DatReaderError(f"invalid title length {title_len}")
        self.title = self._read_utf8(pos, title_len, "title")
        pos += title_len

        self.content, self.word_count, self.size = struct.unpack_from("<QQI", raw, pos)
        pos += 20

        extra_len = self._read_u32(pos, "extra length")
        pos += 4
        extra_bytes = raw[pos : pos + extra_len]
        if len(extra_bytes) != extra_len:
            raise DatReaderError("truncated extra header field")
        self.extra = extra_bytes.decode("utf-8", "replace")
        pos += extra_len

        section_count = self._read_u32(pos, "section count")
        pos += 4

        sections: list[Section] = []
        for _ in range(section_count):
            tab = raw.find(b"\t", pos)
            if tab < 0:
                raise DatReaderError("truncated section table (missing key terminator)")
            key = self._read_utf8(pos, tab - pos, "section key")
            pos = tab + 1
            if pos + 20 > len(raw):
                raise DatReaderError("truncated section table record")
            index_offset, index_count, index_size, data_offset, data_size = struct.unpack_from(
                "<IIIII", raw, pos
            )
            pos += 20
            sections.append(
                Section(
                    key=key,
                    index_offset=index_offset,
                    index_count=index_count,
                    index_size=index_size,
                    data_offset=data_offset,
                    data_size=data_size,
                )
            )

        self.header_end = pos
        self._sections = sections
        self._section_keys_lower = [s.key.lower() for s in sections]

    def _read_u32(self, pos: int, what: str) -> int:
        if pos + 4 > len(self._raw):
            raise DatReaderError(f"truncated {what}")
        return struct.unpack_from("<I", self._raw, pos)[0]

    def _read_utf8(self, pos: int, length: int, what: str) -> str:
        data = self._raw[pos : pos + length]
        if len(data) != length:
            raise DatReaderError(f"truncated {what}")
        try:
            return data.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise DatReaderError(f"{what} is not valid UTF-8: {exc}") from exc

    @property
    def sections(self) -> list[Section]:
        return self._sections

    @property
    def is_xored(self) -> bool:
        return bool(self.type & 0x1000)

    def _decode_block(self, offset: int, size: int, what: str) -> bytes:
        if size <= 0:
            raise DatReaderError(f"{what}: empty block")
        if offset < 0 or offset + size > len(self._raw):
            raise DatReaderError(
                f"{what}: block [{offset}, {offset + size}) is outside the file"
            )
        block = bytearray(self._raw[offset : offset + size])
        if (self.type & 0x0F00) == 0x0300:
            for i in range(len(block)):
                block[i] ^= ((((i * 3) * i + i * 7) + 6) % 63219) & 0xFF
        elif self.is_xored:
            for i in range(len(block)):
                block[i] ^= ((i * 7) % 34967) & 0xFF
        try:
            return zlib.decompress(bytes(block))
        except zlib.error as exc:
            raise DatReaderError(f"{what}: zlib decompression failed: {exc}") from exc

    def _decode_index(self, section: Section) -> tuple[list[str], list[int], list[str]]:
        block = self._decode_block(section.index_offset, section.index_size, f"index {section.key!r}")
        words: list[str] = []
        offsets: list[int] = []
        pos = 0
        for n in range(section.index_count):
            tab = block.find(b"\t", pos)
            if tab < 0:
                raise DatReaderError(
                    f"index {section.key!r}: record {n} is missing its tab terminator"
                )
            try:
                word = block[pos:tab].decode("utf-8")
            except UnicodeDecodeError as exc:
                raise DatReaderError(
                    f"index {section.key!r}: record {n} has invalid UTF-8"
                ) from exc
            pos = tab + 1
            if pos + 4 > len(block):
                raise DatReaderError(
                    f"index {section.key!r}: record {n} is missing its data offset"
                )
            offsets.append(struct.unpack_from(">I", block, pos)[0])
            words.append(word)
            pos += 4
        words_lower = [w.lower() for w in words]
        return words, offsets, words_lower

    def _index(self, section: Section) -> tuple[list[str], list[int], list[str]]:
        key = id(section)
        cached = self._index_cache.get(key)
        if cached is None:
            cached = self._decode_index(section)
            self._index_cache[key] = cached
        return cached

    def _data_block(self, section: Section) -> bytes:
        key = id(section)
        cached = self._data_cache.get(key)
        if cached is None:
            cached = self._decode_block(section.data_offset, section.data_size, f"data {section.key!r}")
            self._data_cache[key] = cached
        return cached

    def _read_entry(self, section: Section, entry_offset: int) -> str:
        data = self._data_block(section)
        if entry_offset < 0 or entry_offset >= len(data):
            raise DatReaderError(
                f"data {section.key!r}: entry offset {entry_offset} is outside the block"
            )
        first = data[entry_offset]
        extra_len_bytes = first >> 6
        length = first & 0x3F
        if entry_offset + 1 + extra_len_bytes > len(data):
            raise DatReaderError(f"data {section.key!r}: truncated entry length")
        for i in range(extra_len_bytes):
            length = (length << 8) | data[entry_offset + 1 + i]
        start = entry_offset + 1 + extra_len_bytes
        end = start + length
        if end > len(data):
            raise DatReaderError(f"data {section.key!r}: truncated entry payload")
        try:
            return data[start:end].decode("utf-8")
        except UnicodeDecodeError as exc:
            raise DatReaderError(f"data {section.key!r}: invalid UTF-8 entry") from exc

    def _section_pos_for(self, word: str) -> int:
        word_lower = word.lower()
        pos = bisect.bisect_right(self._section_keys_lower, word_lower) - 1
        return max(pos, 0)

    def lookup(self, word: str) -> dict[str, object] | None:
        word = word.strip()
        if not word:
            raise DatReaderError("word must not be empty")
        if not self._sections:
            return None
        pos = self._section_pos_for(word)
        section = self._sections[pos]
        words, offsets, words_lower = self._index(section)
        word_lower = word.lower()
        index = bisect.bisect_left(words_lower, word_lower)
        if index >= len(words) or words_lower[index] != word_lower:
            return None
        entry_text = self._read_entry(section, offsets[index])
        try:
            entry: object = json.loads(entry_text)
        except json.JSONDecodeError:
            entry = entry_text
        return {
            "word": words[index],
            "section": section.key,
            "dataEntryOffset": offsets[index],
            "entry": entry,
        }

    def suggest(self, prefix: str, limit: int = 10) -> list[str]:
        if limit < 0:
            raise DatReaderError("limit must be >= 0")
        if limit == 0 or not self._sections:
            return []
        prefix = prefix.strip()
        prefix_lower = prefix.lower()
        start = self._section_pos_for(prefix)
        results: list[str] = []
        seen: set[str] = set()
        for section in self._sections[start:]:
            key_lower = section.key.lower()
            if key_lower > prefix_lower and not key_lower.startswith(prefix_lower):
                break
            words, _offsets, words_lower = self._index(section)
            index = bisect.bisect_left(words_lower, prefix_lower)
            while index < len(words) and words_lower[index].startswith(prefix_lower):
                lowered = words_lower[index]
                if lowered not in seen:
                    seen.add(lowered)
                    results.append(words[index])
                    if len(results) >= limit:
                        return results
                index += 1
        return results

    def iter_words(self) -> Iterator[str]:
        for section in self._sections:
            words, _offsets, _words_lower = self._decode_index(section)
            yield from words

    def info(self) -> dict[str, object]:
        first = self._sections[0].key if self._sections else None
        last = self._sections[-1].key if self._sections else None
        return {
            "file": str(self.path),
            "fileSize": len(self._raw),
            "md5": hashlib.md5(self._raw).hexdigest(),
            "type": f"0x{self.type:04x}",
            "typeDecimal": self.type,
            "xored": self.is_xored,
            "id": self.id,
            "title": self.title,
            "content": self.content,
            "wordCount": self.word_count,
            "sectionCount": len(self._sections),
            "indexCountSum": sum(s.index_count for s in self._sections),
            "size": self.size,
            "extra": self.extra,
            "firstSection": first,
            "lastSection": last,
        }


def _print_info(info: dict[str, object]) -> None:
    order = [
        "file",
        "title",
        "type",
        "id",
        "wordCount",
        "sectionCount",
        "indexCountSum",
        "fileSize",
        "size",
        "md5",
        "firstSection",
        "lastSection",
        "extra",
        "xored",
    ]
    for key in order:
        print(f"{key}: {info[key]}")


def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="dat_reader.py",
        description="Inspect and query legacy offline .dat dictionaries.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    info_parser = sub.add_parser("info", help="print header and section summary")
    info_parser.add_argument("file")
    info_parser.add_argument("--json", action="store_true", help="emit JSON")

    lookup_parser = sub.add_parser("lookup", help="look up one headword")
    lookup_parser.add_argument("file")
    lookup_parser.add_argument("word")

    suggest_parser = sub.add_parser("suggest", help="list headwords with a prefix")
    suggest_parser.add_argument("file")
    suggest_parser.add_argument("prefix")
    suggest_parser.add_argument("limit", nargs="?", type=int, default=10)
    suggest_parser.add_argument("--json", action="store_true", help="emit a JSON array")

    words_parser = sub.add_parser("words", help="dump all headwords")
    words_parser.add_argument("file")
    words_parser.add_argument("--out", help="write to this UTF-8 file instead of stdout")

    return parser


def _normalize_argv(argv: list[str] | None) -> list[str] | None:
    if argv is None:
        raw = sys.argv[1:]
    else:
        raw = list(argv)
    if not raw:
        return raw
    command = raw[0]
    if command == "lookup" and len(raw) >= 3:
        word = raw[2]
        if word.startswith("-") and word != "--" and word not in ("-h", "--help"):
            return [raw[0], raw[1], "--", *raw[2:]]
    if command == "suggest" and len(raw) >= 3:
        rest = raw[2:]
        if "--" not in rest:
            flags = [token for token in rest if token == "--json"]
            values = [token for token in rest if token != "--json"]
            if values and values[0].startswith("-") and values[0] not in ("-h", "--help"):
                return [raw[0], raw[1], *flags, "--", *values]
    return raw


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")

    args = build_argument_parser().parse_args(_normalize_argv(argv))
    try:
        dat = DatReader(args.file)
        if args.command == "info":
            info = dat.info()
            if args.json:
                print(json.dumps(info, ensure_ascii=False, indent=2))
            else:
                _print_info(info)
        elif args.command == "lookup":
            result = dat.lookup(args.word)
            if result is None:
                raise DatReaderError(f"word not found: {args.word!r}")
            print(json.dumps(result, ensure_ascii=False, indent=2))
        elif args.command == "suggest":
            words = dat.suggest(args.prefix, args.limit)
            if args.json:
                print(json.dumps(words, ensure_ascii=False))
            else:
                for word in words:
                    print(word)
        elif args.command == "words":
            if args.out:
                out_path = Path(args.out)
                out_path.parent.mkdir(parents=True, exist_ok=True)
                count = 0
                with out_path.open("w", encoding="utf-8", newline="\n") as handle:
                    for word in dat.iter_words():
                        handle.write(word)
                        handle.write("\n")
                        count += 1
                print(f"Wrote {count} words to {out_path}", file=sys.stderr)
            else:
                for word in dat.iter_words():
                    print(word)
        return 0
    except DatReaderError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    except BrokenPipeError:
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
