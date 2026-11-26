'use strict';

const fs = require('fs');
const zlib = require('zlib');

const XOR_MOD = 34967;
const MAX_INFLATE_SIZE = 64 * 1024 * 1024;
const HEADER_READ_SIZE = 4 * 1024 * 1024;

class LRUCache {
  constructor(limit) {
    this.limit = limit;
    this.map = new Map();
  }

  get(key) {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  set(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.limit) {
      this.map.delete(this.map.keys().next().value);
    }
  }

  clear() {
    this.map.clear();
  }
}

function normalizeWord(word) {
  if (typeof word !== 'string') return '';
  return word
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseHeader(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 52) {
    throw new Error('Invalid dictionary: header too short');
  }
  let pos = 0;
  const type = Number(buffer.readBigUInt64LE(pos));
  pos += 8;
  const id = Number(buffer.readBigUInt64LE(pos));
  pos += 8;
  const titleLength = buffer.readUInt8(pos);
  pos += 1;
  if (pos + titleLength > buffer.length) throw new Error('Invalid dictionary: truncated title');
  const title = buffer.toString('utf8', pos, pos + titleLength);
  pos += titleLength;
  const contentBig = buffer.readBigUInt64LE(pos);
  pos += 8;
  const content = contentBig <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(contentBig) : contentBig.toString();
  const numWordsBig = buffer.readBigUInt64LE(pos);
  pos += 8;
  const numWords = Number(numWordsBig);
  const size = buffer.readUInt32LE(pos);
  pos += 4;
  const extraLength = buffer.readUInt32LE(pos);
  pos += 4;
  if (pos + extraLength > buffer.length) throw new Error('Invalid dictionary: truncated extra field');
  const extra = extraLength > 0 ? buffer.toString('utf8', pos, pos + extraLength) : '';
  pos += extraLength;
  const sectionCount = buffer.readUInt32LE(pos);
  pos += 4;
  if (sectionCount > 200000) throw new Error('Invalid dictionary: unreasonable section count');

  const sections = new Array(sectionCount);
  for (let i = 0; i < sectionCount; i += 1) {
    const tab = buffer.indexOf(0x09, pos);
    if (tab < 0) throw new Error('Invalid dictionary: truncated section table');
    const key = buffer.toString('utf8', pos, tab);
    pos = tab + 1;
    if (pos + 20 > buffer.length) throw new Error('Invalid dictionary: truncated section record');
    const indexOffset = buffer.readUInt32LE(pos);
    pos += 4;
    const indexCount = buffer.readUInt32LE(pos);
    pos += 4;
    const indexSize = buffer.readUInt32LE(pos);
    pos += 4;
    const dataOffset = buffer.readUInt32LE(pos);
    pos += 4;
    const dataSize = buffer.readUInt32LE(pos);
    pos += 4;
    sections[i] = {
      key,
      keyLower: key.toLowerCase(),
      indexOffset,
      indexCount,
      indexSize,
      dataOffset,
      dataSize
    };
  }

  return {
    type,
    id,
    title,
    content,
    numWords,
    size,
    extra,
    sectionCount,
    sections,
    headerSize: pos,
    obfuscated: (type & 0x1000) !== 0
  };
}

function lowerBoundWords(words, target) {
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (words[mid].toLowerCase() < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

class DatDictionary {
  constructor(filePath) {
    this.filePath = filePath;
    this.buffer = null;
    this.header = null;
    this.meta = null;
    this.sectionCache = new LRUCache(14);
    this.dataCache = new LRUCache(8);
    this.entryCache = new LRUCache(400);
    this.suggestionCache = new LRUCache(200);
  }

  exists() {
    try {
      return fs.statSync(this.filePath).isFile();
    } catch {
      return false;
    }
  }

  isOpen() {
    return this.buffer !== null;
  }

  open() {
    if (this.buffer) return this;
    const buffer = fs.readFileSync(this.filePath);
    const header = parseHeader(buffer);
    this.buffer = buffer;
    this.header = header;
    this.meta = this.buildMeta(buffer.length);
    return this;
  }

  buildMeta(fileSize) {
    const header = this.header;
    return {
      title: header.title,
      id: header.id,
      type: header.type,
      numWords: header.numWords,
      sectionCount: header.sectionCount,
      obfuscated: header.obfuscated,
      fileSize,
      filePath: this.filePath,
      available: true
    };
  }

  readMeta() {
    if (this.meta) return this.meta;
    let stat;
    try {
      stat = fs.statSync(this.filePath);
    } catch {
      this.meta = {
        title: null,
        numWords: 0,
        sectionCount: 0,
        fileSize: 0,
        filePath: this.filePath,
        available: false
      };
      return this.meta;
    }
    const readSize = Math.min(stat.size, HEADER_READ_SIZE);
    const chunk = Buffer.allocUnsafe(readSize);
    const fd = fs.openSync(this.filePath, 'r');
    let read = 0;
    try {
      while (read < readSize) {
        const bytes = fs.readSync(fd, chunk, read, readSize - read, read);
        if (bytes <= 0) break;
        read += bytes;
      }
    } finally {
      fs.closeSync(fd);
    }
    let header;
    try {
      header = parseHeader(chunk.subarray(0, read));
    } catch (error) {
      if (readSize < stat.size) {
        header = parseHeader(fs.readFileSync(this.filePath));
      } else {
        throw error;
      }
    }
    this.header = this.header || header;
    this.meta = this.buildMeta(stat.size);
    return this.meta;
  }

  getMeta() {
    if (this.header) return this.buildMeta(this.buffer ? this.buffer.length : this.meta.fileSize);
    return this.readMeta();
  }

  decodeBlock(offset, size) {
    if (!this.buffer) throw new Error('Dictionary is not open');
    if (!Number.isInteger(offset) || !Number.isInteger(size) || offset < 0 || size < 0) {
      throw new Error('Invalid block location');
    }
    if (offset + size > this.buffer.length) throw new Error('Block outside file bounds');
    let block = this.buffer.subarray(offset, offset + size);
    if ((this.header.type & 0x0f00) === 0x0300) {
      const decoded = Buffer.allocUnsafe(size);
      for (let i = 0; i < size; i += 1) {
        decoded[i] = block[i] ^ ((((i * 3) * i + i * 7 + 6) % 63219) & 0xff);
      }
      block = decoded;
    } else if (this.header.obfuscated) {
      const decoded = Buffer.allocUnsafe(size);
      for (let i = 0; i < size; i += 1) {
        decoded[i] = block[i] ^ (((i * 7) % XOR_MOD) & 0xff);
      }
      block = decoded;
    }
    return zlib.inflateSync(block, { maxOutputLength: MAX_INFLATE_SIZE });
  }

  getSection(sectionIndex) {
    const cached = this.sectionCache.get(sectionIndex);
    if (cached) return cached;
    this.open();
    const section = this.header.sections[sectionIndex];
    if (!section) throw new Error('Section index out of range');
    const block = this.decodeBlock(section.indexOffset, section.indexSize);
    const words = new Array(section.indexCount);
    const offsets = new Array(section.indexCount);
    let pos = 0;
    for (let i = 0; i < section.indexCount; i += 1) {
      const tab = block.indexOf(0x09, pos);
      if (tab < 0) throw new Error('Corrupt index block');
      words[i] = block.toString('utf8', pos, tab);
      pos = tab + 1;
      if (pos + 4 > block.length) throw new Error('Corrupt index offsets');
      offsets[i] = block.readUInt32BE(pos);
      pos += 4;
    }
    const sectionData = { section, words, offsets };
    this.sectionCache.set(sectionIndex, sectionData);
    return sectionData;
  }

  getDataBlock(sectionIndex) {
    const cached = this.dataCache.get(sectionIndex);
    if (cached) return cached;
    this.open();
    const section = this.header.sections[sectionIndex];
    if (!section) throw new Error('Section index out of range');
    const data = this.decodeBlock(section.dataOffset, section.dataSize);
    this.dataCache.set(sectionIndex, data);
    return data;
  }

  readEntry(sectionIndex, offset) {
    const data = this.getDataBlock(sectionIndex);
    if (!Number.isInteger(offset) || offset < 0 || offset >= data.length) {
      throw new Error('Entry offset out of range');
    }
    const first = data[offset];
    const extraBytes = (first >> 6) & 3;
    if (offset + 1 + extraBytes > data.length) throw new Error('Corrupt entry length');
    let length = first & 0x3f;
    for (let i = 0; i < extraBytes; i += 1) {
      length = (length << 8) | data[offset + 1 + i];
    }
    const start = offset + 1 + extraBytes;
    if (length < 0 || start + length > data.length) throw new Error('Corrupt entry payload');
    return {
      raw: data.toString('utf8', start, start + length),
      length
    };
  }

  findSectionIndex(lowerWord) {
    if (!this.header) this.open();
    const sections = this.header.sections;
    let lo = 0;
    let hi = sections.length - 1;
    let answer = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      if (sections[mid].keyLower <= lowerWord) {
        answer = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return answer;
  }

  lookup(word) {
    const normalized = normalizeWord(word);
    if (!normalized) return null;
    const lower = normalized.toLowerCase();
    const cached = this.entryCache.get(lower);
    if (cached !== undefined) return cached;
    try {
      this.open();
      const sectionIndex = this.findSectionIndex(lower);
      if (sectionIndex < 0) {
        this.entryCache.set(lower, null);
        return null;
      }
      const sectionData = this.getSection(sectionIndex);
      const position = lowerBoundWords(sectionData.words, lower);
      if (
        position >= sectionData.words.length ||
        sectionData.words[position].toLowerCase() !== lower
      ) {
        this.entryCache.set(lower, null);
        return null;
      }
      const matchedWord = sectionData.words[position];
      const offset = sectionData.offsets[position];
      const entry = this.readEntry(sectionIndex, offset);
      let data = null;
      try {
        data = JSON.parse(entry.raw);
      } catch {
        data = null;
      }
      const result = {
        word: matchedWord,
        section: this.header.sections[sectionIndex].key,
        offset,
        length: entry.length,
        raw: entry.raw,
        data
      };
      this.entryCache.set(lower, result);
      return result;
    } catch (error) {
      this.entryCache.set(lower, null);
      throw error;
    }
  }

  suggest(prefix, limit = 10) {
    const normalized = normalizeWord(prefix);
    if (!normalized) return [];
    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 10));
    const lower = normalized.toLowerCase();
    const cacheKey = `${lower}\u0000${safeLimit}`;
    const cached = this.suggestionCache.get(cacheKey);
    if (cached) return cached.slice();
    this.open();
    const startSection = this.findSectionIndex(lower);
    if (startSection < 0) {
      this.suggestionCache.set(cacheKey, []);
      return [];
    }
    const results = [];
    const seen = new Set();
    outer: for (let sectionIndex = startSection; sectionIndex < this.header.sectionCount; sectionIndex += 1) {
      const sectionData = this.getSection(sectionIndex);
      const start = sectionIndex === startSection ? lowerBoundWords(sectionData.words, lower) : 0;
      for (let i = start; i < sectionData.words.length; i += 1) {
        const word = sectionData.words[i];
        const wordLower = word.toLowerCase();
        if (wordLower.startsWith(lower)) {
          if (!seen.has(wordLower)) {
            seen.add(wordLower);
            results.push(word);
            if (results.length >= safeLimit) break outer;
          }
        } else if (wordLower > lower) {
          break outer;
        }
      }
    }
    this.suggestionCache.set(cacheKey, results);
    return results.slice();
  }

  clearCaches() {
    this.sectionCache.clear();
    this.dataCache.clear();
    this.entryCache.clear();
    this.suggestionCache.clear();
  }
}

function lookup(dictionary, word) {
  return dictionary.lookup(word);
}

function suggest(dictionary, prefix, limit) {
  return dictionary.suggest(prefix, limit);
}

module.exports = {
  DatDictionary,
  LRUCache,
  parseHeader,
  normalizeWord,
  lookup,
  suggest
};
