export const SOURCE_UI = {
  collins: {
    name: '柯林斯',
    english: 'Collins',
    description: 'Collins COBUILD 英英释义、词性与例句',
    icon: 'book',
    className: 'collins',
    example: 'serendipity'
  },
  oxford: {
    name: '牛津',
    english: 'Oxford',
    description: '牛津高阶 + 新牛津 + 英汉双解',
    icon: 'globe',
    className: 'oxford',
    example: 'hello'
  },
  enzh: {
    name: '中文',
    english: 'EN–ZH',
    description: '英汉 / 汉英双向中文释义',
    icon: 'language',
    className: 'enzh',
    example: 'hello'
  },
  wordnet: {
    name: 'WordNet',
    english: 'WordNet',
    description: 'Princeton WordNet 词义网络与同义词',
    icon: 'network',
    className: 'wordnet',
    example: 'beautiful'
  }
};

export const POS_LABELS = {
  'n.': '名词',
  n: '名词',
  'n-count': '可数名词',
  'n-uncount': '不可数名词',
  'n-sing': '单数名词',
  'n-sing-coll': '单数集合名词',
  'n-plural': '复数名词',
  'n-var': '可变名词',
  'n-mass': '不可数名词',
  'v.': '动词',
  v: '动词',
  'v-t': '及物动词',
  'v-i': '不及物动词',
  'v-t/v-i': '及物 / 不及物动词',
  'v-recip': '相互动词',
  'v-link': '系动词',
  'v-link adj': '系动词 + 形容词',
  'adj.': '形容词',
  adj: '形容词',
  'adv.': '副词',
  adv: '副词',
  'pron.': '代词',
  pron: '代词',
  'prep.': '介词',
  prep: '介词',
  'conj.': '连词',
  conj: '连词',
  'interj.': '感叹词',
  interj: '感叹词',
  'det.': '限定词',
  'num.': '数词',
  'art.': '冠词',
  'aux.': '助动词',
  'modal.': '情态动词',
  modal: '情态动词',
  'modal verb': '情态动词',
  convention: '惯用语',
  quest: '疑问词',
  'phrasal verb': '短语动词',
  'sentence connector': '句子连接词',
  abbreviation: '缩写',
  'abbr.': '缩写',
  prefix: '前缀',
  suffix: '后缀',
  'comb in adj': '形容词构词成分',
  'comb in n': '名词构词成分',
  'comb in v': '动词构词成分',
  'phr.': '短语',
  phrase: '短语',
  'vt.': '及物动词',
  'vi.': '不及物动词',
  'int.': '感叹词',
  exclamation: '感叹词',
  noun: '名词',
  verb: '动词',
  adjective: '形容词',
  adverb: '副词',
  pronoun: '代词',
  preposition: '介词',
  conjunction: '连词',
  interjection: '感叹词',
  determiner: '限定词',
  numeral: '数词',
  article: '冠词',
  'auxiliary verb': '助动词',
  'phrasal verb': '短语动词'
};

export const TIPS = [
  '遇到新词时，先读两遍发音，再遮住释义回想中文意思。声音和意义的连接会让记忆更牢。',
  '每天复习 5 个生词，比一次背 50 个更有效。打开生词本，把今天标记为「已掌握」的词再过一遍。',
  '用新词造一个与自己有关的句子，再把它加入生词本。个人化的语境最容易长期记住。',
  '查词时先看柯林斯例句，再看中文释义。先理解语境，再对应母语，能减少「只记住翻译」的问题。',
  '睡前花三分钟浏览最近查询。睡眠会帮助大脑整理当天接触到的词汇。',
  '阅读中遇到生词，先根据上下文猜一遍，再查词典。这个猜测过程本身会加深记忆。'
];

export const ICON_PATHS = {
  search: '<circle cx="10.8" cy="10.8" r="6.6"></circle><path d="m15.7 15.7 4.3 4.3"></path>',
  star: '<path d="m12 3.7 2.5 5.1 5.6.8-4.05 3.95 1 5.6L12 16.5l-5.05 2.65 1-5.6L3.9 9.6l5.6-.8L12 3.7Z"></path>',
  volume: '<path d="M4 9.4v5.2h3.3L12 18.5V5.5L7.3 9.4H4Z"></path><path d="M15.4 9.1a4 4 0 0 1 0 5.8M17.9 6.7a7.4 7.4 0 0 1 0 10.6"></path>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"></path>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"></path>',
  chevronRight: '<path d="m9 5 7 7-7 7"></path>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"></path>',
  trash: '<path d="M4.5 7.5h15M9.5 11v6M14.5 11v6M6.5 7.5l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12M9.5 7.5v-2h5v2"></path>',
  download: '<path d="M12 4v10M8 10l4 4 4-4M5 19h14"></path>',
  upload: '<path d="M12 15V5M8 9l4-4 4 4M5 19h14"></path>',
  refresh: '<path d="M20 11a8 8 0 1 0-.9 4.6M20 5v6h-6"></path>',
  info: '<circle cx="12" cy="12" r="8.5"></circle><path d="M12 11v5M12 7.8v.2"></path>',
  alert: '<path d="M12 4.5 21 19H3L12 4.5Z"></path><path d="M12 9.5v4M12 16.6v.2"></path>',
  book: '<path d="M5.5 4.5h11.8a1.7 1.7 0 0 1 1.7 1.7v13.3H7.2a1.7 1.7 0 0 1-1.7-1.7V4.5Z"></path><path d="M5.5 4.5v13.3c0 .9.8 1.7 1.7 1.7h11.8M9 8.5h6.5M9 12h4.5"></path>',
  globe: '<circle cx="12" cy="12" r="8.4"></circle><path d="M3.7 12h16.6M12 3.6c2.2 2.4 3.4 5.4 3.4 8.4s-1.2 6-3.4 8.4c-2.2-2.4-3.4-5.4-3.4-8.4s1.2-6 3.4-8.4Z"></path>',
  language: '<path d="M4 5.5h9M8.5 3.5v2M6 5.5c.5 3.6 2.6 6.7 5.8 8.4M11.5 5.5c-.6 3.2-2.5 5.9-5.2 7.4"></path><path d="m12.5 20 4-10 4 10M14 16.5h5"></path>',
  network: '<circle cx="12" cy="5" r="2.2"></circle><circle cx="5.2" cy="18" r="2.2"></circle><circle cx="18.8" cy="18" r="2.2"></circle><path d="M10.5 7 6.6 15.9M13.5 7l3.9 8.9M7.4 18h9.2"></path>',
  clock: '<circle cx="12" cy="12" r="8.4"></circle><path d="M12 7.5V12l3.1 2"></path>',
  sparkles: '<path d="m12 3 1.5 4.1L17.5 9l-4 1.9L12 15l-1.5-4.1L6.5 9l4-1.9L12 3ZM18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2ZM5 14l.6 1.7 1.7.6-1.7.6L5 18.6l-.6-1.7-1.7-.6 1.7-.6L5 14Z"></path>',
  lightbulb: '<path d="M9 18h6M10 21h4M8.2 14.5A6.5 6.5 0 1 1 15.8 14.5c-.8.6-1.3 1.5-1.3 2.5H9.5c0-1-.5-1.9-1.3-2.5Z"></path>',
  moon: '<path d="M20 14.6A8.7 8.7 0 0 1 9.4 4a8.8 8.8 0 1 0 10.6 10.6Z"></path>',
  sun: '<circle cx="12" cy="12" r="4.2"></circle><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5l1.5 1.5M17 17l1.5 1.5M18.5 5.5 17 7M7 17l-1.5 1.5"></path>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  x: '<path d="m7 7 10 10M17 7 7 17"></path>',
  layers: '<path d="m12 3.5 8.5 4.6L12 12.7 3.5 8.1 12 3.5Z"></path><path d="m4.5 12 7.5 4 7.5-4M4.5 15.7l7.5 4 7.5-4"></path>',
  database: '<ellipse cx="12" cy="6" rx="7.2" ry="3"></ellipse><path d="M4.8 6v12c0 1.7 3.2 3 7.2 3s7.2-1.3 7.2-3V6M4.8 12c0 1.7 3.2 3 7.2 3s7.2-1.3 7.2-3"></path>',
  shield: '<path d="M12 3.5 19 6v5.2c0 4.3-2.9 7.4-7 9.3-4.1-1.9-7-5-7-9.3V6l7-2.5Z"></path><path d="m8.8 12 2.2 2.2 4.2-4.4"></path>',
  undo: '<path d="M8 8H4V4M4.5 8a8 8 0 1 1-1 7.5"></path>',
  folder: '<path d="M3.5 6.8h6l1.8 2h9.2v9.4a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7V6.8Z"></path>'
};

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    if (character === '&') return '&amp;';
    if (character === '<') return '&lt;';
    if (character === '>') return '&gt;';
    if (character === '"') return '&quot;';
    return '&#39;';
  });
}

export function attr(value) {
  return escapeHtml(value);
}

export function richText(value) {
  return escapeHtml(value)
    .replace(/&lt;b&gt;/gi, '<strong>')
    .replace(/&lt;\/b&gt;/gi, '</strong>')
    .replace(/&lt;i&gt;/gi, '<em>')
    .replace(/&lt;\/i&gt;/gi, '</em>')
    .replace(/&lt;arrow&gt;/gi, '')
    .replace(/&lt;\/arrow&gt;/gi, '')
    .replace(/&lt;\/?[a-z][^&]*?&gt;/gi, '')
    .replace(/\r?\n/g, '<br>');
}

export function stripTags(value) {
  return String(value).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null) return [];
  return [value];
}

export function asString(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}

export function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

export function formatCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return new Intl.NumberFormat('zh-CN').format(number);
}

export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

export function formatToday() {
  const date = new Date();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 · ${weekdays[date.getDay()]}`;
}

export function relativeTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diff = Date.now() - date.getTime();
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} 天前`;
  return formatDate(value);
}

export function dayNumber() {
  const now = new Date();
  return Math.floor(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2020, 0, 1)) / 86400000
  );
}

export function posLabel(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const key = raw.toLowerCase().replace(/\s+/g, ' ');
  if (POS_LABELS[key]) return POS_LABELS[key];
  if (key.startsWith('n-')) return '名词';
  if (key.startsWith('v-')) return '动词';
  if (key.startsWith('adj')) return '形容词';
  if (key.startsWith('adv')) return '副词';
  return raw;
}

export function uniquePosItems(values, limit = 6) {
  const seen = new Set();
  const result = [];
  for (const value of asArray(values)) {
    const label = posLabel(value);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    result.push({ raw: value, label });
    if (result.length >= limit) break;
  }
  return result;
}

export function wordLink(word, className = 'inline-word') {
  const clean = String(word || '').trim();
  if (!clean) return '';
  return `<button type="button" class="${className}" data-action="search-word" data-word="${attr(clean)}">${escapeHtml(clean)}</button>`;
}

export function sourceStatusInfo(source) {
  if (!source) return { text: '未知', className: 'is-missing', countText: '—' };
  if (!source.available) {
    return { text: '未安装', className: 'is-missing', countText: '未检测到数据包' };
  }
  if (source.error) {
    return { text: '读取异常', className: 'is-loading', countText: '无法读取数据' };
  }
  if (source.id === 'oxford' && !source.loaded) {
    if (source.loading) return { text: '加载中', className: 'is-loading', countText: '正在读取牛津数据…' };
    return { text: '待加载', className: 'is-loading', countText: '数据包已找到' };
  }
  if (!source.count) {
    return { text: '可用', className: '', countText: '等待索引' };
  }
  return {
    text: '离线可用',
    className: '',
    countText: `${formatCount(source.count)} 词`
  };
}