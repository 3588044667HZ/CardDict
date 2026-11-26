'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

class OxfordSource {
  constructor(directory) {
    this.directory = directory;
    this.filePath = null;
    this.index = null;
    this.meta = null;
    this.count = 0;
    this.loaded = false;
    this.loading = null;
    this.error = null;
    this.rescan();
  }

  findFile() {
    const candidates = ['oxford.json', 'oxford.json.gz'];
    for (const name of candidates) {
      const candidate = path.join(this.directory, name);
      if (fs.existsSync(candidate)) return candidate;
    }
    try {
      const match = fs
        .readdirSync(this.directory)
        .find((name) => /^oxford\.json(\.gz)?$/i.test(name));
      return match ? path.join(this.directory, match) : null;
    } catch {
      return null;
    }
  }

  rescan() {
    this.filePath = this.findFile();
    this.index = null;
    this.meta = null;
    this.count = 0;
    this.loaded = false;
    this.loading = null;
    this.error = null;
  }

  status() {
    return {
      available: Boolean(this.filePath),
      loaded: this.loaded,
      loading: Boolean(this.loading),
      count: this.count,
      meta: this.meta,
      error: this.error,
      path: this.filePath || path.join(this.directory, 'oxford.json')
    };
  }

  scheduleLoad() {
    if (!this.filePath || this.loaded) return this.loading;
    if (this.loading) return this.loading;
    this.loading = this.load().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  async load() {
    try {
      const filePath = this.filePath;
      let raw = await fs.promises.readFile(filePath);
      if (filePath.toLowerCase().endsWith('.gz')) raw = zlib.gunzipSync(raw);
      let text = raw.toString('utf8');
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      const parsed = JSON.parse(text);
      this.ingest(parsed);
      this.error = null;
      return true;
    } catch (error) {
      this.loaded = false;
      this.error = error && error.message ? error.message : 'Oxford 数据加载失败';
      return false;
    }
  }

  ingest(parsed) {
    if (!parsed || typeof parsed !== 'object') throw new Error('Oxford 数据包格式无效');
    const meta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};
    let entries = parsed.entries;
    if (!entries && parsed.data && typeof parsed.data === 'object') entries = parsed.data;
    if (!entries && parsed.dictionary && typeof parsed.dictionary === 'object') entries = parsed.dictionary;
    if (!entries && !Array.isArray(parsed) && !parsed.meta) entries = parsed;
    if (!entries) throw new Error('Oxford 数据包缺少 entries 字段');

    const index = new Map();
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        const word = entry.word || entry.headword || entry.headWord;
        if (typeof word !== 'string' || !word.trim()) continue;
        index.set(word.trim().toLowerCase(), { word: word.trim(), entry });
      }
    } else if (typeof entries === 'object') {
      for (const word of Object.keys(entries)) {
        const entry = entries[word];
        if (!word || !entry) continue;
        index.set(word.trim().toLowerCase(), { word, entry });
      }
    } else {
      throw new Error('Oxford 数据包 entries 格式无效');
    }

    this.index = index;
    this.count = Number(meta.count) || index.size;
    this.meta = {
      source: typeof meta.source === 'string' ? meta.source : 'Oxford',
      version: meta.version || null,
      built: meta.built || meta.date || null,
      count: this.count
    };
    this.loaded = true;
  }

  async ensureLoaded() {
    if (this.loaded) return true;
    if (!this.filePath) throw new Error('牛津数据包尚未安装');
    await this.scheduleLoad();
    if (!this.loaded) throw new Error(this.error || '牛津数据加载失败');
    return true;
  }

  async lookup(word) {
    if (typeof word !== 'string' || !word.trim()) return null;
    if (!this.filePath) return null;
    await this.ensureLoaded();
    const hit = this.index.get(word.trim().toLowerCase());
    if (!hit) return null;
    return { word: hit.word, entry: hit.entry };
  }
}

module.exports = { OxfordSource };
