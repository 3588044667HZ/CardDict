'use strict';

const path = require('path');
const { DatDictionary, LRUCache, normalizeWord } = require('./dat-parser.js');
const { OxfordSource } = require('./oxford.js');

const DAILY_WORDS = [
  'serendipity',
  'resilient',
  'ephemeral',
  'wanderlust',
  'luminous',
  'solace',
  'cherish',
  'endeavor',
  'pristine',
  'eloquent',
  'tranquil',
  'vivid',
  'gratitude',
  'harmony',
  'adventure',
  'blossom',
  'curious',
  'delight',
  'embrace',
  'flourish',
  'glimpse',
  'inspire',
  'journey',
  'kindle',
  'linger',
  'mosaic',
  'nurture',
  'optimism',
  'radiant',
  'splendid'
];

const SOURCE_META = {
  collins: {
    name: '柯林斯',
    nameEn: 'Collins COBUILD',
    description: '英英释义、词性、例句与星级',
    fileName: 'collins.dat'
  },
  oxford: {
    name: '牛津',
    nameEn: 'Oxford',
    description: '牛津高阶 + 新牛津 + 双解数据',
    fileName: 'oxford_advance.dat'
  },
  enzh: {
    name: '中文',
    nameEn: 'English-Chinese',
    description: '英汉 / 汉英双向中文释义',
    fileName: 'enzh-CN.dat'
  },
  wordnet: {
    name: 'WordNet',
    nameEn: 'WordNet',
    description: '英文词义网络与同义词',
    fileName: 'ee.dat'
  }
};

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null) return [];
  return [value];
}

function cleanText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function collectCollinsEntries(data) {
  const list = data && data.collins && data.collins.collins_entries;
  return asArray(list);
}

function extractCollinsPhonetic(data) {
  for (const entry of collectCollinsEntries(data)) {
    if (entry && typeof entry.phonetic === 'string' && entry.phonetic.trim()) {
      return entry.phonetic.trim();
    }
  }
  return '';
}

function extractCollinsStars(data) {
  const stars = [];
  for (const entry of collectCollinsEntries(data)) {
    if (entry && entry.star !== undefined && entry.star !== null && entry.star !== '') {
      stars.push(String(entry.star));
    }
  }
  return stars;
}

function extractCollinsPos(data) {
  const result = [];
  for (const entry of collectCollinsEntries(data)) {
    const entryList = asArray(entry && entry.entries && entry.entries.entry);
    for (const sense of entryList) {
      for (const tran of asArray(sense && sense.tran_entry)) {
        const pos = tran && tran.pos_entry && tran.pos_entry.pos;
        if (typeof pos === 'string' && pos.trim()) result.push(pos.trim());
      }
    }
  }
  return result;
}

function extractCollinsWordForms(data, headword) {
  const forms = [];
  const target = cleanText(headword).toLowerCase();
  for (const entry of collectCollinsEntries(data)) {
    const basics = asArray(entry && entry.basic_entries && entry.basic_entries.basic_entry);
    for (const basic of basics) {
      const wordforms = asArray(basic && basic.wordforms && basic.wordforms.wordform);
      for (const form of wordforms) {
        const word = cleanText(form && form.word);
        if (!word) continue;
        if (word.toLowerCase() === target) continue;
        if (!forms.some((item) => item.toLowerCase() === word.toLowerCase())) forms.push(word);
      }
    }
  }
  return forms;
}

function extractCollinsSeeAlso(data) {
  const links = [];
  for (const entry of collectCollinsEntries(data)) {
    const basics = asArray(entry && entry.basic_entries && entry.basic_entries.basic_entry);
    for (const basic of basics) {
      for (const see of asArray(basic && basic.sees && basic.sees.see)) {
        const word = cleanText(see && see.seeword);
        if (word && !links.some((item) => item.toLowerCase() === word.toLowerCase())) links.push(word);
      }
    }
  }
  return links;
}

function extractEnzhPos(data) {
  const result = [];
  const eh = data && data.eh;
  if (eh && Array.isArray(eh.trs)) {
    for (const item of eh.trs) {
      const match = /^([a-z]{1,6}\.)\s+/i.exec(cleanText(item && item.i));
      if (match) result.push(match[1].toLowerCase());
    }
  }
  return result;
}

function extractWordnetPos(data) {
  const result = [];
  const word = data && data.ee && data.ee.word;
  if (word && Array.isArray(word.trs)) {
    for (const item of word.trs) {
      const pos = cleanText(item && item.pos);
      if (pos) result.push(pos.toLowerCase());
    }
  }
  return result;
}

function extractWordnetPhonetic(data) {
  const word = data && data.ee && data.ee.word;
  return word && typeof word.phone === 'string' ? word.phone.trim() : '';
}

function extractOxfordPos(entry) {
  if (!entry || typeof entry !== 'object') return [];
  const result = [];
  for (const value of asArray(entry.pos)) {
    if (typeof value !== 'string') continue;
    for (const part of value.split(/[,/;]+/)) {
      if (part.trim()) result.push(part.trim().toLowerCase());
    }
  }
  return result;
}

function firstWordListEntry(data) {
  const list = data && data.wordList;
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[0] && typeof list[0] === 'object' ? list[0] : null;
}

function extractAdvancePos(data) {
  const entry = firstWordListEntry(data);
  if (!entry) return [];
  const result = [];
  const head = entry['h-g'] || entry;
  for (const item of asArray(head.p)) {
    const pos = cleanText(item && item.p);
    if (pos) result.push(pos);
  }
  for (const group of asArray(entry['p-g'])) {
    for (const item of asArray(group && group.p)) {
      const pos = cleanText(item && item.p);
      if (pos) result.push(pos);
    }
  }
  return result;
}

function extractNewOxfordPos(data) {
  const entry = firstWordListEntry(data);
  if (!entry) return [];
  const result = [];
  for (const group of asArray(entry.typeArray)) {
    const pos = cleanText(group && group.type);
    if (pos) result.push(pos);
  }
  return result;
}

function stripSlashes(value) {
  return cleanText(value).replace(/^\/+|\/+$/g, '');
}

function extractAdvancePhonetics(data) {
  const entry = firstWordListEntry(data);
  const head = entry && entry['h-g'];
  const phonetics = head && head['i-g'];
  return {
    uk: stripSlashes(phonetics && phonetics.i && phonetics.i.content),
    us: stripSlashes(phonetics && phonetics.y && phonetics.y.content)
  };
}

function extractNewOxfordPhonetics(data) {
  const entry = firstWordListEntry(data);
  if (!entry) return { uk: '', us: '' };
  return {
    uk: stripSlashes(entry.GBMark),
    us: stripSlashes(entry.USMark)
  };
}

function extractOxfordPhonetics(entry) {
  if (!entry || typeof entry !== 'object') return { uk: '', us: '' };
  const phonetics = entry.phonetics || entry.pronunciations || {};
  const pick = (...keys) => {
    for (const key of keys) {
      const value = phonetics[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (value && typeof value === 'object' && typeof value.value === 'string') return value.value.trim();
    }
    return '';
  };
  return {
    uk: pick('bre', 'uk', 'brE', 'ukphone', 'british'),
    us: pick('us', 'ame', 'amE', 'usphone', 'american', 'name')
  };
}

function uniqueLower(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(clean);
  }
  return result;
}

class DictionaryService {
  constructor({ dictDir, oxfordDir, store }) {
    this.dictDir = dictDir;
    this.store = store;
    this.dictionaries = {
      collins: new DatDictionary(path.join(dictDir, 'collins.dat')),
      enzh: new DatDictionary(path.join(dictDir, 'enzh-CN.dat')),
      wordnet: new DatDictionary(path.join(dictDir, 'ee.dat')),
      oxfordAdvance: new DatDictionary(path.join(dictDir, 'oxford_advance.dat')),
      newoxford: new DatDictionary(path.join(dictDir, 'newoxford.dat'))
    };
    this.oxford = new OxfordSource(oxfordDir);
    this.glossCache = new LRUCache(800);
    this.starCache = new LRUCache(500);
    this.suggestionCache = new LRUCache(150);
  }

  safeMeta(dictionary) {
    try {
      const meta = dictionary.getMeta();
      return {
        available: Boolean(meta.available),
        count: Number(meta.numWords) || 0,
        title: meta.title || null,
        fileSize: meta.fileSize || 0,
        path: meta.filePath || ''
      };
    } catch (error) {
      return {
        available: false,
        count: 0,
        title: null,
        fileSize: 0,
        path: dictionary.filePath,
        error: error && error.message
      };
    }
  }

  sourceStatuses() {
    const collins = this.safeMeta(this.dictionaries.collins);
    const enzh = this.safeMeta(this.dictionaries.enzh);
    const wordnet = this.safeMeta(this.dictionaries.wordnet);
    const advance = this.safeMeta(this.dictionaries.oxfordAdvance);
    const newOxford = this.safeMeta(this.dictionaries.newoxford);
    const oxford = this.oxford.status();
    const oxfordAvailable = advance.available || newOxford.available || oxford.available;
    const oxfordLoaded = advance.available || newOxford.available || oxford.loaded;
    const oxfordLayers = [
      {
        id: 'oxfordAdvance',
        label: '牛津高阶',
        available: advance.available,
        count: advance.count,
        path: advance.path
      },
      {
        id: 'newoxford',
        label: '新牛津',
        available: newOxford.available,
        count: newOxford.count,
        path: newOxford.path
      },
      {
        id: 'oxfordPack',
        label: '双解数据',
        available: oxford.available,
        count: oxford.count,
        path: oxford.path,
        loaded: oxford.loaded,
        loading: oxford.loading,
        error: oxford.error
      }
    ];
    return [
      {
        id: 'collins',
        ...SOURCE_META.collins,
        available: collins.available,
        count: collins.count,
        fileSize: collins.fileSize,
        path: collins.path,
        loading: false,
        error: collins.error || null
      },
      {
        id: 'oxford',
        ...SOURCE_META.oxford,
        available: oxfordAvailable,
        count: (advance.count || 0) + (newOxford.count || 0) + (oxford.count || 0),
        fileSize: (advance.fileSize || 0) + (newOxford.fileSize || 0),
        path: advance.available ? advance.path : newOxford.available ? newOxford.path : oxford.path,
        loading: oxford.loading,
        loaded: oxfordLoaded,
        error: !advance.available && !newOxford.available ? oxford.error : null,
        meta: oxford.meta,
        layers: oxfordLayers
      },
      {
        id: 'enzh',
        ...SOURCE_META.enzh,
        available: enzh.available,
        count: enzh.count,
        fileSize: enzh.fileSize,
        path: enzh.path,
        loading: false,
        error: enzh.error || null
      },
      {
        id: 'wordnet',
        ...SOURCE_META.wordnet,
        available: wordnet.available,
        count: wordnet.count,
        fileSize: wordnet.fileSize,
        path: wordnet.path,
        loading: false,
        error: wordnet.error || null
      }
    ];
  }

  lookupDat(id, word) {
    const dictionary = this.dictionaries[id];
    if (!dictionary) return { available: false, found: false, error: '未知词典来源' };
    let meta;
    try {
      meta = dictionary.getMeta();
    } catch (error) {
      return { available: false, found: false, error: error.message };
    }
    if (!meta.available) {
      return { available: false, found: false, error: '数据文件缺失' };
    }
    try {
      const result = dictionary.lookup(word);
      if (!result) return { available: true, found: false, error: null };
      return {
        available: true,
        found: true,
        matched: result.word,
        section: result.section,
        rawLength: result.length,
        data: result.data,
        error: result.data ? null : '词条 JSON 解析失败'
      };
    } catch (error) {
      return { available: true, found: false, error: error && error.message };
    }
  }

  async lookupOxfordPack(word) {
    const status = this.oxford.status();
    if (!status.available) {
      return { available: false, found: false, error: '牛津数据包尚未安装' };
    }
    try {
      const result = await this.oxford.lookup(word);
      if (!result) return { available: true, found: false, error: null, loading: false };
      return {
        available: true,
        found: true,
        matched: result.word,
        data: result.entry,
        error: null,
        loading: false
      };
    } catch (error) {
      return {
        available: true,
        found: false,
        error: error && error.message,
        loading: Boolean(this.oxford.status().loading)
      };
    }
  }

  async lookupOxford(word) {
    const advance = this.lookupDat('oxfordAdvance', word);
    const newOxford = this.lookupDat('newoxford', word);
    const packStatus = this.oxford.status();
    let pack = null;
    if (!advance.found && !newOxford.found) {
      pack = await this.lookupOxfordPack(word);
    }
    const layers = [
      {
        id: 'oxfordAdvance',
        label: '牛津高阶',
        available: advance.available,
        found: advance.found,
        matched: advance.matched || null,
        error: advance.error || null
      },
      {
        id: 'newoxford',
        label: '新牛津',
        available: newOxford.available,
        found: newOxford.found,
        matched: newOxford.matched || null,
        error: newOxford.error || null
      },
      {
        id: 'oxfordPack',
        label: '双解数据',
        available: pack ? pack.available : packStatus.available,
        found: Boolean(pack && pack.found),
        matched: (pack && pack.matched) || null,
        error: pack ? pack.error || null : null,
        loading: Boolean(pack && pack.loading)
      }
    ];
    const found = advance.found || newOxford.found || Boolean(pack && pack.found);
    const available = advance.available || newOxford.available || (pack ? pack.available : packStatus.available);
    const matched = advance.matched || newOxford.matched || (pack && pack.matched) || '';
    const errorLayer = layers.find((layer) => layer.available && layer.error && !layer.found);
    return {
      available,
      found,
      matched,
      data: pack && pack.found ? pack.data : null,
      advance: advance.found ? advance.data : null,
      newOxford: newOxford.found ? newOxford.data : null,
      layers,
      error: !found && errorLayer ? errorLayer.error : null,
      loading: Boolean(pack && pack.loading)
    };
  }

  getGloss(word) {
    const normalized = normalizeWord(word);
    if (!normalized) return '';
    const cached = this.glossCache.get(normalized.toLowerCase());
    if (cached !== undefined) return cached;
    let gloss = '';
    try {
      const result = this.dictionaries.enzh.lookup(normalized);
      const data = result && result.data;
      if (data && data.eh && Array.isArray(data.eh.trs)) {
        gloss = data.eh.trs
          .map((item) => cleanText(item && item.i))
          .filter(Boolean)
          .slice(0, 3)
          .join('；');
      } else if (data && data.he && Array.isArray(data.he.trans)) {
        gloss = data.he.trans
          .map((item) => cleanText(item && item.w))
          .filter(Boolean)
          .slice(0, 3)
          .join('；');
      }
    } catch {
      gloss = '';
    }
    this.glossCache.set(normalized.toLowerCase(), gloss);
    return gloss;
  }

  getStar(word) {
    const normalized = normalizeWord(word);
    if (!normalized) return 0;
    const key = normalized.toLowerCase();
    const cached = this.starCache.get(key);
    if (cached !== undefined) return cached;
    let star = 0;
    try {
      const result = this.dictionaries.collins.lookup(normalized);
      const stars = extractCollinsStars(result && result.data);
      if (stars.length > 0) star = Number(stars[0]) || 0;
    } catch {
      star = 0;
    }
    this.starCache.set(key, star);
    return star;
  }

  async suggest(query, options = {}) {
    const normalized = normalizeWord(query);
    if (normalized.length < 1) return [];
    const lower = normalized.toLowerCase();
    const zhEnabled = options.zh !== false;
    const cacheKey = `${lower}\u0000${zhEnabled ? 1 : 0}`;
    const cached = this.suggestionCache.get(cacheKey);
    if (cached) return cached.map((item) => ({ ...item }));

    const collinsWords = [];
    const enzhWords = [];
    try {
      collinsWords.push(...this.dictionaries.collins.suggest(normalized, 48));
    } catch {}
    try {
      enzhWords.push(...this.dictionaries.enzh.suggest(normalized, 24));
    } catch {}

    const candidates = uniqueLower([...collinsWords, ...enzhWords]);
    if (candidates.length === 0) {
      this.suggestionCache.set(cacheKey, []);
      return [];
    }

    const scored = candidates.map((word) => {
      const wordLower = word.toLowerCase();
      const star = this.getStar(word);
      const exact = wordLower === lower ? 1000 : 0;
      return {
        word,
        star,
        source: collinsWords.some((item) => item.toLowerCase() === wordLower) ? 'collins' : 'enzh',
        score: exact + star * 40 - Math.min(word.length, 60)
      };
    });
    scored.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
    const top = scored.slice(0, 10);
    const result = top.map((item) => ({
      word: item.word,
      gloss: zhEnabled ? this.getGloss(item.word) : '',
      star: item.star,
      source: item.source
    }));
    this.suggestionCache.set(cacheKey, result);
    return result.map((item) => ({ ...item }));
  }

  async buildDetail(word, options = {}) {
    const query = cleanText(word).slice(0, 120);
    if (!query) {
      return { found: false, word: '', query: '', sources: {}, related: [] };
    }

    const collins = this.lookupDat('collins', query);
    const enzh = this.lookupDat('enzh', query);
    const wordnet = this.lookupDat('wordnet', query);
    let oxford = { available: false, found: false, error: '牛津数据包尚未安装' };
    if (!options.skipOxford) {
      oxford = await this.lookupOxford(query);
    }

    const sources = { collins, oxford, enzh, wordnet };
    const foundSources = ['collins', 'oxford', 'enzh', 'wordnet'].filter(
      (id) => sources[id] && sources[id].found
    );
    const found = foundSources.length > 0;
    const displayWord =
      (collins.found && collins.matched) ||
      (oxford.found && oxford.matched) ||
      (enzh.found && enzh.matched) ||
      (wordnet.found && wordnet.matched) ||
      query;

    const pos = uniqueLower([
      ...extractCollinsPos(collins.data),
      ...extractOxfordPos(oxford.data),
      ...extractAdvancePos(oxford.advance),
      ...extractNewOxfordPos(oxford.newOxford),
      ...extractWordnetPos(wordnet.data),
      ...extractEnzhPos(enzh.data)
    ]);
    const collinsPhonetic = extractCollinsPhonetic(collins.data);
    const wordnetPhonetic = extractWordnetPhonetic(wordnet.data);
    const oxfordPhonetic = extractOxfordPhonetics(oxford.data);
    const advancePhonetic = extractAdvancePhonetics(oxford.advance);
    const newOxfordPhonetic = extractNewOxfordPhonetics(oxford.newOxford);
    const enzhData = enzh.data && enzh.data.eh ? enzh.data.eh : {};
    const phonetics = {
      uk:
        cleanText(enzhData.ukphone) ||
        advancePhonetic.uk ||
        newOxfordPhonetic.uk ||
        oxfordPhonetic.uk ||
        collinsPhonetic ||
        wordnetPhonetic,
      us: cleanText(enzhData.usphone) || advancePhonetic.us || newOxfordPhonetic.us || oxfordPhonetic.us,
      collins: collinsPhonetic,
      wordnet: wordnetPhonetic
    };

    const wordForms = extractCollinsWordForms(collins.data, displayWord);
    const seeAlso = extractCollinsSeeAlso(collins.data);
    const stars = extractCollinsStars(collins.data);

    if (found && options.recordHistory !== false) {
      this.store.addHistory(displayWord);
    }

    let related = [];
    if (!found) {
      const suggestions = await this.suggest(query, { zh: true });
      related = suggestions.map((item) => item.word);
    }

    return {
      query,
      word: displayWord,
      found,
      foundSources,
      sources,
      pos,
      phonetics,
      wordForms,
      seeAlso,
      stars,
      gloss: this.getGloss(displayWord),
      saved: found ? this.store.isSaved(displayWord) : false,
      related
    };
  }

  pickDailyWord() {
    const now = new Date();
    const dayNumber = Math.floor(
      (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000
    );
    return DAILY_WORDS[((dayNumber % DAILY_WORDS.length) + DAILY_WORDS.length) % DAILY_WORDS.length];
  }

  async getHomeData() {
    let daily = null;
    const start = new Date();
    const startDay = Math.floor(
      (Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()) - Date.UTC(2020, 0, 1)) / 86400000
    );
    for (let i = 0; i < DAILY_WORDS.length; i += 1) {
      const word = DAILY_WORDS[(startDay + i) % DAILY_WORDS.length];
      const detail = await this.buildDetail(word, { recordHistory: false, skipOxford: true });
      if (detail.found && detail.sources.collins.found && detail.sources.enzh.found) {
        daily = {
          ...detail,
          gloss: this.getGloss(detail.word)
        };
        break;
      }
    }
    const recent = this.store.getHistory().slice(0, 6);
    return {
      date: new Date().toISOString(),
      daily,
      wordbookStats: this.store.getWordbookStats(),
      recent,
      sources: this.sourceStatuses()
    };
  }

  getRandomWord() {
    return DAILY_WORDS[Math.floor(Math.random() * DAILY_WORDS.length)];
  }

  scheduleOxfordLoad() {
    if (!this.oxford.status().available) return null;
    return this.oxford.scheduleLoad();
  }

  refreshSources() {
    this.oxford.rescan();
    return this.sourceStatuses();
  }

  async warm() {
    const ids = ['collins', 'enzh', 'wordnet'];
    for (const id of ids) {
      const dictionary = this.dictionaries[id];
      if (!dictionary || dictionary.isOpen()) continue;
      try {
        dictionary.open();
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
}

module.exports = { DictionaryService, SOURCE_META, DAILY_WORDS };
