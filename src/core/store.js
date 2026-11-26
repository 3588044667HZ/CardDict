'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_SETTINGS = {
  theme: 'system',
  fontSize: 'medium',
  suggestionsZh: true,
  showExamples: true,
  ttsProvider: 'system'
};

const THEMES = new Set(['system', 'light', 'dark']);
const FONT_SIZES = new Set(['small', 'medium', 'large']);
const MAX_HISTORY = 80;

function atomicWrite(filePath, value) {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  try {
    fs.renameSync(tempPath, filePath);
  } catch {
    try {
      fs.copyFileSync(tempPath, filePath);
    } finally {
      try {
        fs.unlinkSync(tempPath);
      } catch {}
    }
  }
}

function readJson(filePath, fallback) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    if (error && error.code !== 'ENOENT') {
      try {
        fs.renameSync(filePath, `${filePath}.corrupt-${Date.now()}`);
      } catch {}
    }
    return fallback;
  }
}

function cleanWord(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, 120);
}

function cleanGloss(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, 240);
}

function validIso(value) {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

class DataStore {
  constructor(directory) {
    this.directory = directory;
    this.settingsPath = path.join(directory, 'settings.json');
    this.wordbookPath = path.join(directory, 'wordbook.json');
    this.historyPath = path.join(directory, 'history.json');
    fs.mkdirSync(directory, { recursive: true });
    this.settings = this.loadSettings();
    this.wordbook = this.loadWordbook();
    this.history = this.loadHistory();
  }

  loadSettings() {
    const raw = readJson(this.settingsPath, {});
    const settings = { ...DEFAULT_SETTINGS };
    if (raw && typeof raw === 'object') {
      if (THEMES.has(raw.theme)) settings.theme = raw.theme;
      if (FONT_SIZES.has(raw.fontSize)) settings.fontSize = raw.fontSize;
      if (typeof raw.suggestionsZh === 'boolean') settings.suggestionsZh = raw.suggestionsZh;
      if (typeof raw.showExamples === 'boolean') settings.showExamples = raw.showExamples;
      if (typeof raw.ttsProvider === 'string' && raw.ttsProvider.trim()) settings.ttsProvider = raw.ttsProvider.trim().slice(0, 40);
    }
    return settings;
  }

  loadWordbook() {
    const raw = readJson(this.wordbookPath, { words: [] });
    const words = [];
    const seen = new Set();
    if (raw && Array.isArray(raw.words)) {
      for (const item of raw.words) {
        if (!item || typeof item !== 'object') continue;
        const word = cleanWord(item.word);
        if (!word) continue;
        const lower = word.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        words.push({
          word,
          gloss: cleanGloss(item.gloss),
          addedAt: validIso(item.addedAt) || new Date().toISOString(),
          learnedAt: validIso(item.learnedAt)
        });
      }
    }
    return { words };
  }

  loadHistory() {
    const raw = readJson(this.historyPath, { items: [] });
    const items = [];
    const seen = new Set();
    if (raw && Array.isArray(raw.items)) {
      for (const item of raw.items) {
        if (!item || typeof item !== 'object') continue;
        const word = cleanWord(item.word);
        if (!word) continue;
        const lower = word.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        items.push({ word, at: validIso(item.at) || new Date().toISOString() });
        if (items.length >= MAX_HISTORY) break;
      }
    }
    return { items };
  }

  saveSettings() {
    atomicWrite(this.settingsPath, this.settings);
  }

  saveWordbook() {
    atomicWrite(this.wordbookPath, { version: 1, words: this.wordbook.words });
  }

  saveHistory() {
    atomicWrite(this.historyPath, { version: 1, items: this.history.items });
  }

  getSettings() {
    return { ...this.settings };
  }

  updateSettings(patch) {
    if (!patch || typeof patch !== 'object') return this.getSettings();
    const next = { ...this.settings };
    if (THEMES.has(patch.theme)) next.theme = patch.theme;
    if (FONT_SIZES.has(patch.fontSize)) next.fontSize = patch.fontSize;
    if (typeof patch.suggestionsZh === 'boolean') next.suggestionsZh = patch.suggestionsZh;
    if (typeof patch.showExamples === 'boolean') next.showExamples = patch.showExamples;
    if (typeof patch.ttsProvider === 'string' && patch.ttsProvider.trim()) next.ttsProvider = patch.ttsProvider.trim().slice(0, 40);
    this.settings = next;
    this.saveSettings();
    return this.getSettings();
  }

  getWordbook() {
    return this.wordbook.words.map((item) => ({ ...item }));
  }

  isSaved(word) {
    const lower = cleanWord(word).toLowerCase();
    if (!lower) return false;
    return this.wordbook.words.some((item) => item.word.toLowerCase() === lower);
  }

  addWord(word, gloss = '') {
    const clean = cleanWord(word);
    if (!clean) return { added: false, word: '' };
    const lower = clean.toLowerCase();
    const existing = this.wordbook.words.find((item) => item.word.toLowerCase() === lower);
    if (existing) {
      if (gloss && !existing.gloss) {
        existing.gloss = cleanGloss(gloss);
        this.saveWordbook();
      }
      return { added: false, word: existing.word, item: { ...existing } };
    }
    const item = {
      word: clean,
      gloss: cleanGloss(gloss),
      addedAt: new Date().toISOString(),
      learnedAt: null
    };
    this.wordbook.words.unshift(item);
    this.saveWordbook();
    return { added: true, word: item.word, item: { ...item } };
  }

  addMany(items) {
    if (!Array.isArray(items)) return { added: 0, skipped: 0, total: this.wordbook.words.length };
    let added = 0;
    let skipped = 0;
    for (const raw of items) {
      if (!raw || typeof raw !== 'object') {
        skipped += 1;
        continue;
      }
      const word = cleanWord(raw.word);
      if (!word) {
        skipped += 1;
        continue;
      }
      const lower = word.toLowerCase();
      if (this.wordbook.words.some((item) => item.word.toLowerCase() === lower)) {
        skipped += 1;
        continue;
      }
      this.wordbook.words.push({
        word,
        gloss: cleanGloss(raw.gloss),
        addedAt: validIso(raw.addedAt) || new Date().toISOString(),
        learnedAt: validIso(raw.learnedAt)
      });
      added += 1;
    }
    if (added > 0) this.saveWordbook();
    return { added, skipped, total: this.wordbook.words.length };
  }

  removeWord(word) {
    const lower = cleanWord(word).toLowerCase();
    if (!lower) return { removed: false, item: null };
    const index = this.wordbook.words.findIndex((item) => item.word.toLowerCase() === lower);
    if (index < 0) return { removed: false, item: null };
    const [item] = this.wordbook.words.splice(index, 1);
    this.saveWordbook();
    return { removed: true, item: { ...item } };
  }

  restoreWord(item) {
    if (!item || typeof item !== 'object') return { restored: false };
    const word = cleanWord(item.word);
    if (!word) return { restored: false };
    const lower = word.toLowerCase();
    if (this.wordbook.words.some((entry) => entry.word.toLowerCase() === lower)) {
      return { restored: false };
    }
    this.wordbook.words.unshift({
      word,
      gloss: cleanGloss(item.gloss),
      addedAt: validIso(item.addedAt) || new Date().toISOString(),
      learnedAt: validIso(item.learnedAt)
    });
    this.saveWordbook();
    return { restored: true };
  }

  setLearned(word, learned) {
    const lower = cleanWord(word).toLowerCase();
    if (!lower) return { updated: false, item: null };
    const item = this.wordbook.words.find((entry) => entry.word.toLowerCase() === lower);
    if (!item) return { updated: false, item: null };
    const nextLearned = typeof learned === 'boolean' ? learned : !item.learnedAt;
    item.learnedAt = nextLearned ? new Date().toISOString() : null;
    this.saveWordbook();
    return { updated: true, item: { ...item } };
  }

  getHistory() {
    return this.history.items.map((item) => ({ ...item }));
  }

  addHistory(word) {
    const clean = cleanWord(word);
    if (!clean) return this.history.items.slice();
    const lower = clean.toLowerCase();
    this.history.items = this.history.items.filter((item) => item.word.toLowerCase() !== lower);
    this.history.items.unshift({ word: clean, at: new Date().toISOString() });
    if (this.history.items.length > MAX_HISTORY) this.history.items.length = MAX_HISTORY;
    this.saveHistory();
    return this.history.items.slice();
  }

  clearHistory() {
    this.history.items = [];
    this.saveHistory();
    return [];
  }

  getWordbookStats() {
    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const total = this.wordbook.words.length;
    const learned = this.wordbook.words.filter((item) => item.learnedAt).length;
    const addedThisWeek = this.wordbook.words.filter((item) => {
      const time = new Date(item.addedAt).getTime();
      return !Number.isNaN(time) && time >= weekAgo;
    }).length;
    return {
      total,
      learned,
      learning: total - learned,
      addedThisWeek
    };
  }

  exportWordbook() {
    return {
      app: 'CardDict',
      version: 1,
      exportedAt: new Date().toISOString(),
      words: this.getWordbook()
    };
  }
}

module.exports = {
  DataStore,
  atomicWrite,
  cleanWord,
  cleanGloss,
  DEFAULT_SETTINGS
};
