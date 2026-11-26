# Legacy offline .dat dictionary format

This document describes a legacy, reverse-engineered container format used by some offline `.dat` dictionary files. It is documented for interoperability, parser maintenance, and data migration. It is not an official specification, and real-world files may vary.

Dictionary data is not included in this repository; the notes below describe the file format only.

All integers in the file header and section table are stored big-endian on disk, but legacy readers reverse the bytes, so read them as little-endian (`struct.unpack('<Q'/'<I')`). Strings are UTF-8.

## Header
- u64 LE `type` (e.g. 0x1004; bit 0x1000 set => blocks are XOR-obfuscated)
- u64 LE `id` (e.g. 139)
- u8 signed length + UTF-8 `title`
- u64 LE `content`
- u64 LE `numWords`
- u32 LE `size`
- u32 LE + UTF-8 `extra` (usually empty)
- u32 LE `sectionCount`
- sectionCount records:
  - UTF-8 section key terminated by 0x09 (tab)
  - u32 LE indexOffset
  - u32 LE indexCount
  - u32 LE indexSize
  - u32 LE dataOffset
  - u32 LE dataSize

## Block decoding
- If type & 0x1000: for each byte i in block: b[i] ^= ((i*7) % 34967) & 0xff
- Then zlib.decompress (standard zlib wrapper; after XOR the header is 78 9c).

## Index block
indexCount records:
- UTF-8 word terminated by 0x09
- u32 BE (big-endian!) dataEntryOffset

## Data block
At dataEntryOffset, a variable-length record:
- first byte: top 2 bits = nExtraLenBytes (0..3), low 6 bits = high length bits
- length = (b0 & 0x3f) << (8*nExtraLenBytes) | next bytes big-endian
- entry = UTF-8 bytes at offset + 1 + nExtraLenBytes, length bytes
- Entry content is a JSON string (e.g. {"collins":...}, {"ee":...}, etc.).

## Lookup algorithm
- Binary search section keys (case-insensitive) to find the section whose key <= word.
- Decode the section index block, binary search the word, get dataEntryOffset.
- Decode the data block entry.
- Suggestions: iterate section indexes whose key is near the prefix; words are sorted within section.

## Variant: type 0x1304
The same header, section table, tab-terminated index records, 4-byte big-endian
entry offsets and varint data-record framing are used, but the block
obfuscation differs:

- If `(type & 0x0f00) == 0x0300` (observed type `0x1304`):
  for each byte index i: `b[i] ^= ((((i*3)*i + i*7) + 6) % 63219) & 0xff`
- Then standard zlib decompress.

The old variant `type 0x1004` uses `(i*7) % 34967`.

Entry JSON may be a full WordNet/Collins object or, for Oxford,
`{"wordList":[ ... ]}`. Oxford `.dat` files observed in the wild use
type `0x1304` and decode to `wordList` entries.
