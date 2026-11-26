import {
  asArray,
  asString,
  attr,
  escapeHtml,
  firstString,
  posLabel,
  richText,
  stripTags,
  wordLink
} from './core.js';

function showExamples(options) {
  return !options || options.showExamples !== false;
}

export function collinsShortDefinition(data) {
  const entries = asArray(data && data.collins && data.collins.collins_entries);
  for (const entry of entries) {
    const senses = asArray(entry && entry.entries && entry.entries.entry);
    for (const sense of senses) {
      for (const tran of asArray(sense && sense.tran_entry)) {
        const text = stripTags(asString(tran && tran.tran));
        if (text) return text;
      }
    }
  }
  return '';
}

export function collinsFirstExample(data) {
  const entries = asArray(data && data.collins && data.collins.collins_entries);
  for (const entry of entries) {
    const senses = asArray(entry && entry.entries && entry.entries.entry);
    for (const sense of senses) {
      for (const tran of asArray(sense && sense.tran_entry)) {
        for (const sentence of asArray(tran && tran.exam_sents && tran.exam_sents.sent)) {
          const text = firstString(sentence && sentence.eng_sent, sentence && sentence.en);
          if (text) return text;
        }
      }
    }
  }
  return '';
}

function findNote(entry, keys) {
  if (!entry || typeof entry !== 'object') return '';
  for (const key of keys) {
    const value = entry[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function renderCollinsExamples(sentences, options) {
  if (!showExamples(options)) return '';
  const list = asArray(sentences).filter(Boolean);
  if (list.length === 0) return '';
  const items = list
    .map((sentence) => {
      if (typeof sentence === 'string') {
        return `<li class="example-item"><span class="example-en">${richText(sentence)}</span></li>`;
      }
      const english = firstString(sentence.eng_sent, sentence.en, sentence.english, sentence.sent);
      const chinese = firstString(sentence.chn_sent, sentence.zh, sentence.chinese, sentence.cn);
      if (!english && !chinese) return '';
      return `<li class="example-item">${english ? `<span class="example-en">${richText(english)}</span>` : ''}${chinese ? `<span class="example-zh">${richText(chinese)}</span>` : ''}</li>`;
    })
    .filter(Boolean);
  if (items.length === 0) return '';
  return `<ul class="example-list">${items.join('')}</ul>`;
}

export function renderCollins(data, options) {
  const root = data && data.collins;
  if (!root) return renderUnknown(data);
  const entries = asArray(root.collins_entries);
  if (entries.length === 0) return renderUnknown(data);
  let html = '';
  for (const collinsEntry of entries) {
    if (!collinsEntry || typeof collinsEntry !== 'object') continue;
    const basics = asArray(collinsEntry.basic_entries && collinsEntry.basic_entries.basic_entry);
    const notes = [];
    const seeAlso = [];
    for (const basic of basics) {
      const otherloc = asString(basic && basic.otherloc);
      if (otherloc) notes.push(`其他拼写：${otherloc}`);
      for (const see of asArray(basic && basic.sees && basic.sees.see)) {
        const word = asString(see && see.seeword);
        if (word) seeAlso.push(word);
      }
    }
    const hwas = asString(collinsEntry.hwas);
    const senseList = asArray(collinsEntry.entries && collinsEntry.entries.entry);
    const senses = [];
    for (const sense of senseList) {
      if (!sense || typeof sense !== 'object') continue;
      let tranEntries = asArray(sense.tran_entry);
      if (tranEntries.length === 0 && (sense.tran || sense.headword || sense.pos_entry)) {
        tranEntries = [sense];
      }
      for (const tran of tranEntries) {
        if (!tran || typeof tran !== 'object') continue;
        const pos = asString(tran.pos_entry && tran.pos_entry.pos);
        const gram = asString(tran.gram);
        const trademark = asString(tran.trademark);
        const headword = asString(tran.headword);
        const definition = asString(tran.tran);
        const examples = renderCollinsExamples(tran.exam_sents && tran.exam_sents.sent, options);
        const note = findNote(tran, ['chn', 'tran_cn', 'cn_tran', 'tip', 'tips', 'note']);
        if (!definition && !headword && !examples && !note) continue;
        senses.push(`
          <div class="sense">
            <div class="sense-head">
              ${pos ? `<span class="pos-badge" title="${attr(pos)}">${escapeHtml(posLabel(pos))}</span>` : ''}
              ${gram ? `<span class="gram-chip">${escapeHtml(gram)}</span>` : ''}
              ${trademark ? `<span class="trademark-chip">${escapeHtml(trademark)}</span>` : ''}
            </div>
            ${definition ? `<p class="sense-def">${richText(definition)}</p>` : ''}
            ${!definition && headword ? `<p class="sense-related">派生词 ${wordLink(headword)}${pos ? ` · ${escapeHtml(posLabel(pos))}` : ''}</p>` : ''}
            ${note ? `<div class="entry-note">${richText(note)}</div>` : ''}
            ${examples}
          </div>
        `);
      }
    }
    if (senses.length === 0 && notes.length === 0 && !hwas && seeAlso.length === 0) continue;
    html += `
      <div class="entry-group">
        ${collinsEntry.super_headword ? `<h4 class="entry-group-title">${escapeHtml(collinsEntry.super_headword)}</h4>` : ''}
        ${hwas ? `<div class="entry-note">又作 ${escapeHtml(hwas)}</div>` : ''}
        ${notes.length ? `<div class="entry-note">${notes.map(escapeHtml).join(' · ')}</div>` : ''}
        <div class="sense-list">${senses.join('')}</div>
        ${seeAlso.length ? `<div class="see-also">参见 ${seeAlso.map((word) => wordLink(word)).join(' ')}</div>` : ''}
      </div>
    `;
  }
  if (!html) return renderUnknown(data);
  return html;
}

export function splitChineseTranslation(text) {
  const clean = stripTags(text);
  const match = /^([A-Za-z]{1,8}\.)\s*(.*)$/s.exec(clean);
  if (match && match[2]) return { pos: match[1], text: match[2] };
  return { pos: '', text: clean };
}

export function renderChinese(data) {
  const root = data && typeof data === 'object' ? data : {};
  let eh = root.eh && typeof root.eh === 'object' ? root.eh : null;
  const he = root.he && typeof root.he === 'object' ? root.he : null;
  if (!eh && !he && Array.isArray(root.trs)) eh = root;
  let html = '';
  if (eh) {
    const trs = asArray(eh.trs);
    const items = trs
      .map((item) => {
        const text = asString(item && item.i);
        if (!text) return '';
        const split = splitChineseTranslation(text);
        return `
          <div class="zh-sense">
            ${split.pos ? `<span class="zh-pos">${escapeHtml(posLabel(split.pos))}</span>` : ''}
            <p class="zh-text">${richText(split.text)}</p>
          </div>
        `;
      })
      .filter(Boolean);
    if (items.length > 0) {
      html += `<div class="zh-sense-list">${items.join('')}</div>`;
    }
    const extras = {};
    for (const [key, value] of Object.entries(eh)) {
      if (['trs', 'usphone', 'ukphone'].includes(key)) continue;
      if (value === null || value === undefined || value === '') continue;
      extras[key] = value;
    }
    if (Object.keys(extras).length > 0) html += renderUnknown(extras);
  }
  if (he) {
    const translations = asArray(he.trans);
    const rows = translations
      .map((item) => {
        const word = firstString(item && item.w, item && item.word, item);
        if (!word) return '';
        const type = asString(item && item.type);
        return `<div class="zh-trans"><span class="zh-trans-word">${escapeHtml(word)}</span>${type ? `<span class="zh-trans-type">${escapeHtml(type)}</span>` : ''}</div>`;
      })
      .filter(Boolean);
    if (rows.length > 0) {
      html += `
        <div class="entry-group">
          <h4 class="entry-group-title">汉英释义</h4>
          <div>${rows.join('')}</div>
        </div>
      `;
    }
  }
  if (!html) return renderUnknown(data);
  return html;
}
function wordnetDefinition(item) {
  if (!item || typeof item !== 'object') return '';
  const label = item.l;
  if (typeof label === 'string') return label;
  if (label && typeof label === 'object') {
    return firstString(label.i, label.value, label.en, label.text);
  }
  return firstString(item.definition, item.gloss, item.meaning);
}

function wordnetExamples(item) {
  const exam = item && item.exam;
  const inner = exam && exam.i;
  const forms = inner && inner.f;
  const sentences = forms && forms.l;
  return asArray(sentences)
    .map((sentence) => (typeof sentence === 'string' ? sentence : firstString(sentence && sentence.i, sentence && sentence.en, sentence)))
    .filter(Boolean);
}

function wordnetSimilar(item) {
  const values = asArray(item && item['similar-words']);
  return values
    .map((entry) => (typeof entry === 'string' ? entry : firstString(entry && entry.similar, entry && entry.word, entry && entry.i)))
    .filter(Boolean);
}

export function renderWordNet(data) {
  const word = data && data.ee && data.ee.word;
  if (!word || typeof word !== 'object') return renderUnknown(data);
  const groups = asArray(word.trs);
  let html = '';
  for (const group of groups) {
    if (!group || typeof group !== 'object') continue;
    const pos = asString(group.pos);
    const senses = asArray(group.tr);
    if (senses.length === 0) continue;
    const rows = [];
    senses.forEach((item, index) => {
      const definition = wordnetDefinition(item);
      const examples = wordnetExamples(item);
      const similar = wordnetSimilar(item);
      if (!definition && examples.length === 0 && similar.length === 0) return;
      rows.push(`
        <div class="wn-def">
          <span class="wn-number">${index + 1}</span>
          <div class="wn-def-body">
            ${definition ? `<p class="wn-text">${richText(definition)}</p>` : ''}
            ${examples.length ? `<ul class="wn-examples">${examples.map((example) => `<li class="wn-example">${richText(example)}</li>`).join('')}</ul>` : ''}
            ${similar.length ? `<div class="similar-row"><span class="similar-label">近义</span>${similar.map((entry) => wordLink(entry, 'similar-chip')).join('')}</div>` : ''}
          </div>
        </div>
      `);
    });
    if (rows.length === 0) continue;
    html += `
      <div class="wn-pos-group">
        <h4 class="wn-pos-title">${escapeHtml(posLabel(pos) || pos || '释义')}</h4>
        ${rows.join('')}
      </div>
    `;
  }
  if (!html) return renderUnknown(data);
  const source = data.ee.source;
  const sourceName = firstString(source && source.name, 'WordNet');
  const sourceUrl = firstString(source && source.url);
  return `${html}<div class="entry-note">词义来源：${escapeHtml(sourceName)}${sourceUrl ? ` · ${escapeHtml(sourceUrl)}` : ''}</div>`;
}

function oxfordExamples(value) {
  return asArray(value)
    .map((example) => {
      if (typeof example === 'string') return { en: example, zh: '' };
      if (!example || typeof example !== 'object') return null;
      const en = firstString(example.en, example.english, example.example, example.text, example.i);
      const zh = firstString(example.zh, example.chinese, example.cn, example.chs, example.translation);
      if (!en && !zh) return null;
      return { en, zh };
    })
    .filter(Boolean);
}

function oxfordLabels(value) {
  return asArray(value)
    .map((label) => {
      if (typeof label === 'string') return label;
      if (label && typeof label === 'object') return firstString(label.en, label.text, label.name, label.label);
      return '';
    })
    .filter(Boolean);
}

function renderOxfordPhrases(value) {
  const phrases = asArray(value);
  if (phrases.length === 0) return '';
  const rows = phrases
    .map((phrase) => {
      if (typeof phrase === 'string') {
        return `<div class="phrase-row"><span class="phrase-text">${richText(phrase)}</span></div>`;
      }
      if (!phrase || typeof phrase !== 'object') return '';
      const word = firstString(phrase.phrase, phrase.word, phrase.en, phrase.text);
      const definition = firstString(phrase.definition, phrase.meaning, phrase.zh, phrase.translation);
      const examples = oxfordExamples(phrase.examples);
      if (!word && !definition) return '';
      return `
        <div class="phrase-row">
          ${word ? `<span class="phrase-word">${escapeHtml(word)}</span>` : ''}
          <span class="phrase-text">${richText(definition)}${examples.length ? `<br>${examples.map((example) => escapeHtml(example.en || example.zh)).join('<br>')}` : ''}</span>
        </div>
      `;
    })
    .filter(Boolean);
  if (rows.length === 0) return '';
  return `<div class="phrases-block"><h4>短语</h4>${rows.join('')}</div>`;
}

export function renderOxford(data) {
  const entries = asArray(data).filter((entry) => entry !== null && entry !== undefined);
  if (entries.length === 0) return renderUnknown(data);
  let html = '';
  for (const entry of entries) {
    if (typeof entry === 'string') {
      html += `<div class="oxford-group"><p class="oxford-text">${richText(entry)}</p></div>`;
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const posValue = entry.pos || entry.partOfSpeech || entry.posName;
    const posList = Array.from(
      new Set(
        asArray(posValue)
          .flatMap((pos) => String(asString(pos) || pos).split(/[,/;]+/))
          .map((pos) => posLabel(pos) || asString(pos))
          .filter(Boolean)
      )
    );
    let definitions = asArray(entry.definitions || entry.senses || entry.means);
    if (definitions.length === 0 && entry.definition) {
      definitions = [
        {
          definition: entry.definition,
          examples: entry.examples,
          labels: entry.labels,
          cefr: entry.cefr
        }
      ];
    }
    const rows = [];
    definitions.forEach((definition, index) => {
      if (typeof definition === 'string') {
        rows.push(`
          <div class="oxford-def">
            <span class="wn-number">${rows.length + 1}</span>
            <div class="oxford-def-body"><p class="oxford-text">${richText(definition)}</p></div>
          </div>
        `);
        return;
      }
      if (!definition || typeof definition !== 'object') return;
      const text = firstString(
        definition.definition,
        definition.text,
        definition.en,
        definition.meaning,
        definition.mean,
        definition.zh
      );
      const labels = oxfordLabels(definition.labels || definition.label);
      const cefr = firstString(definition.cefr, definition.level);
      const examples = oxfordExamples(definition.examples || definition.example);
      if (!text && examples.length === 0) return;
      rows.push(`
        <div class="oxford-def">
          <span class="wn-number">${index + 1}</span>
          <div class="oxford-def-body">
            ${labels.length || cefr ? `<div class="oxford-labels">${labels.map((label) => `<span class="label-chip">${escapeHtml(label)}</span>`).join('')}${cefr ? `<span class="cefr-chip">${escapeHtml(cefr)}</span>` : ''}</div>` : ''}
            ${text ? `<p class="oxford-text">${richText(text)}</p>` : ''}
            ${examples.length ? `<ul class="oxford-examples">${examples.map((example) => `<li>${richText(example.en || '')}${example.zh ? `<span class="example-zh">${richText(example.zh)}</span>` : ''}</li>`).join('')}</ul>` : ''}
          </div>
        </div>
      `);
    });
    const phrases = renderOxfordPhrases(entry.phrases);
    if (rows.length === 0 && !phrases) {
      html += renderUnknown(entry);
      continue;
    }
    html += `
      <div class="oxford-group">
        ${posList.length ? `<h4 class="oxford-pos">${escapeHtml(posList.join(' · '))}</h4>` : ''}
        ${rows.join('')}
        ${phrases}
      </div>
    `;
  }
  if (!html) return renderUnknown(data);
  return html;
}

function wordListEntry(data) {
  const list = data && data.wordList;
  return Array.isArray(list) ? list[0] || null : null;
}

export function splitBilingual(text) {
  const value = String(text || '');
  const index = value.search(/[\u3400-\u9fff\uf900-\ufaff]/);
  if (index < 0) return { en: value.trim(), zh: '' };
  if (index === 0) return { en: '', zh: value.trim() };
  let en = value.slice(0, index);
  let zh = value.slice(index);
  const bracketMatch = /[([{（【《「『“‘<]+$/.exec(en);
  if (bracketMatch) {
    zh = bracketMatch[0] + zh;
    en = en.slice(0, -bracketMatch[0].length);
  }
  zh = zh.trim().replace(/^<([^<>]{1,6})>/, '〔$1〕');
  return { en: en.trim(), zh };
}

function advanceLabelText(value) {
  return asArray(value)
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (!item || typeof item !== 'object') return '';
      return firstString(item.r, item.gr, item.g, item.q);
    })
    .filter(Boolean)
    .slice(0, 4);
}

function renderAdvanceExamples(value, options) {
  if (!showExamples(options)) return '';
  const items = asArray(value)
    .map((example) => {
      if (!example || typeof example !== 'object') return '';
      const en = asString(example.content);
      const zh = asString(example.chn && example.chn.content);
      if (!en && !zh) return '';
      return `<li>${en ? richText(en) : ''}${zh ? `<span class="example-zh">${richText(zh)}</span>` : ''}</li>`;
    })
    .filter(Boolean);
  if (items.length === 0) return '';
  return `<ul class="oxford-examples">${items.join('')}</ul>`;
}

function collectAdvanceDefinitions(entry) {
  const head = entry && (entry['h-g'] || entry);
  if (!head) return null;
  const definitions = [];
  const visited = new WeakSet();

  function pushDefinition(node, pos) {
    const definition = node.d || node.ud;
    if (!definition || typeof definition !== 'object') return;
    const text = asString(definition.content);
    const zh = asString(definition.chn && definition.chn.content);
    if (!text && !zh) return;
    const pv = asArray(node.pv)
      .map((item) => asString(item))
      .filter(Boolean)
      .join(' / ');
    const phrase = firstString(node.id, pv, asString(node.v));
    const labels = [
      ...advanceLabelText(node.r),
      ...advanceLabelText(definition.r),
      ...advanceLabelText(definition.gr)
    ];
    definitions.push({
      pos: pos || '',
      phrase,
      text,
      zh,
      labels: Array.from(new Set(labels)),
      examples: node.x
    });
  }

  function walk(node, pos) {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, pos);
      return;
    }
    if (typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);
    let currentPos = pos;
    if (Array.isArray(node.p)) {
      const parts = node.p.map((item) => asString(item && item.p)).filter(Boolean);
      if (parts.length > 0) currentPos = parts.join(' / ');
    }
    pushDefinition(node, currentPos);
    for (const key of ['h-g', 'n-g', 'sd-g', 'd-g', 's-g', 'p-g', 'pv-g', 'pvp-g', 'id-g', 'phr-g', 'x-g']) {
      if (node[key]) walk(node[key], currentPos);
    }
  }

  walk(entry, '');
  return {
    head,
    headword: asString(head.h),
    variants: asArray(head['vs-g'])
      .map((item) => asString(item && item.vs))
      .filter(Boolean),
    definitions
  };
}

export function displayPosLabel(value) {
  return String(value || '')
    .split(/\s*\/\s*/)
    .map((part) => posLabel(part) || part)
    .join(' / ');
}

function renderAdvanceDefinitions(definitions, options) {
  const groups = new Map();
  for (const definition of definitions) {
    const key = definition.pos || '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(definition);
  }
  const html = [];
  for (const [pos, list] of groups.entries()) {
    const rows = list
      .map((definition, index) => {
        const labels = definition.labels.length
          ? `<div class="oxford-labels">${definition.labels.map((label) => `<span class="label-chip">${richText(label)}</span>`).join('')}</div>`
          : '';
        return `
          <div class="oxford-def">
            <span class="wn-number">${index + 1}</span>
            <div class="oxford-def-body">
              ${definition.phrase ? `<div class="oxford-phrase">${richText(definition.phrase)}</div>` : ''}
              ${labels}
              ${definition.text ? `<p class="oxford-text">${richText(definition.text)}</p>` : ''}
              ${definition.zh ? `<p class="oxford-zh">${richText(definition.zh)}</p>` : ''}
              ${renderAdvanceExamples(definition.examples, options)}
            </div>
          </div>
        `;
      })
      .join('');
    html.push(`
      <div class="oxford-pos-group">
        ${pos ? `<h4 class="oxford-pos">${escapeHtml(displayPosLabel(pos))}</h4>` : ''}
        ${rows}
      </div>
    `);
  }
  return html.join('');
}

export function renderOxfordAdvance(data, options) {
  const parsed = collectAdvanceDefinitions(wordListEntry(data));
  if (!parsed) return renderUnknown(data);
  const variants = parsed.variants.length
    ? `<div class="entry-note">又作 ${parsed.variants.map(escapeHtml).join(' · ')}</div>`
    : '';
  const body = renderAdvanceDefinitions(parsed.definitions, options);
  if (!body) return renderUnknown(data);
  return `${variants}${body}`;
}
function collectMeaningStrings(value, output) {
  if (typeof value === 'string') {
    if (value.trim()) output.push(value.trim());
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectMeaningStrings(item, output);
    return;
  }
  if (value && typeof value === 'object') {
    if (value.meaning !== undefined) collectMeaningStrings(value.meaning, output);
    else {
      const text = firstString(value.en, value.content, value.text, value.zh, value.chs);
      if (text) output.push(text);
    }
  }
}

function renderNewOxfordExamples(value, options) {
  if (!showExamples(options)) return '';
  const items = asArray(value)
    .map((example) => {
      if (!example || typeof example !== 'object') return '';
      const en = firstString(example.eng, example.en, example.english);
      const zh = firstString(example.chs, example.zh, example.chinese);
      if (!en && !zh) return '';
      return `<li>${en ? richText(en) : ''}${zh ? `<span class="example-zh">${richText(zh)}</span>` : ''}</li>`;
    })
    .filter(Boolean);
  if (items.length === 0) return '';
  return `<ul class="oxford-examples">${items.join('')}</ul>`;
}

function newOxfordDefinitionFromNode(node, depth) {
  if (!node || typeof node !== 'object') return null;
  const meanings = [];
  collectMeaningStrings(node.meaning, meanings);
  const examples = asArray(node.exampleArray || node.examples);
  const special = asString(node.special);
  if (meanings.length === 0 && examples.length === 0 && !special) return null;
  return {
    parts: meanings.map(splitBilingual),
    examples,
    special,
    depth
  };
}

function renderNewOxfordDefinition(definition, index, options) {
  const partHtml = definition.parts
    .map(
      (part) =>
        `${part.en ? `<p class="oxford-text">${richText(part.en)}</p>` : ''}${part.zh ? `<p class="oxford-zh">${richText(part.zh)}</p>` : ''}`
    )
    .join('');
  return `
    <div class="oxford-def ${definition.depth ? 'is-detail' : ''}">
      <span class="wn-number">${index + 1}</span>
      <div class="oxford-def-body">
        ${definition.special ? `<div class="entry-note">${richText(definition.special)}</div>` : ''}
        ${partHtml}
        ${renderNewOxfordExamples(definition.examples, options)}
      </div>
    </div>
  `;
}

function renderNewOxfordPhrases(list, title, options) {
  const phrases = asArray(list);
  if (phrases.length === 0) return '';
  const rows = phrases
    .map((item) => {
      if (!item || typeof item !== 'object') return '';
      const phrase = firstString(item.phrase, item.word);
      const meanings = [];
      collectMeaningStrings(item.meaning, meanings);
      for (const group of asArray(item.meaningArray)) collectMeaningStrings(group && group.meaning, meanings);
      const examples = [
        ...asArray(item.exampleArray),
        ...asArray(item.meaningArray).flatMap((group) => asArray(group && group.exampleArray))
      ];
      if (!phrase && meanings.length === 0) return '';
      const exampleHtml = showExamples(options)
        ? asArray(examples)
            .map((example) => {
              if (!example || typeof example !== 'object') return '';
              const en = firstString(example.eng, example.en, example.english);
              const zh = firstString(example.chs, example.zh, example.chinese);
              if (!en && !zh) return '';
              return `<br><span class="example-en">${richText(en)}</span>${zh ? `<br><span class="example-zh">${richText(zh)}</span>` : ''}`;
            })
            .join('')
        : '';
      return `
        <div class="phrase-row">
          <span class="phrase-word">${escapeHtml(phrase)}</span>
          <span class="phrase-text">${meanings.map((meaning) => `${richText(meaning)}<br>`).join('')}${exampleHtml}</span>
        </div>
      `;
    })
    .filter(Boolean);
  if (rows.length === 0) return '';
  return `<div class="phrases-block"><h4>${escapeHtml(title)}</h4>${rows.join('')}</div>`;
}

export function renderNewOxford(data, options) {
  const entry = wordListEntry(data);
  if (!entry) return renderUnknown(data);
  const groups = [];
  for (const typeGroup of asArray(entry.typeArray)) {
    if (!typeGroup || typeof typeGroup !== 'object') continue;
    const definitions = [];
    const base = newOxfordDefinitionFromNode(typeGroup, 0);
    if (base) definitions.push(base);
    for (const meaning of asArray(typeGroup.meaningArray)) {
      const definition = newOxfordDefinitionFromNode(meaning, 0);
      if (definition) definitions.push(definition);
      for (const detail of asArray(meaning && meaning.detailArray)) {
        const detailDefinition = newOxfordDefinitionFromNode(detail, 1);
        if (detailDefinition) definitions.push(detailDefinition);
      }
    }
    const supplement = asArray(typeGroup.supplement)
      .map((item) => asString(item))
      .filter(Boolean);
    if (definitions.length === 0 && supplement.length === 0) continue;
    const rows = definitions.map((definition, index) => renderNewOxfordDefinition(definition, index, options)).join('');
    groups.push(`
      <div class="oxford-pos-group">
        ${typeGroup.type ? `<h4 class="oxford-pos">${escapeHtml(posLabel(typeGroup.type) || typeGroup.type)}</h4>` : ''}
        ${supplement.length ? `<div class="entry-note">${supplement.map(richText).join(' · ')}</div>` : ''}
        ${rows}
      </div>
    `);
  }
  const supplements = asArray(entry.supplement)
    .map((item) => asString(item))
    .filter(Boolean);
  const phrases = [
    renderNewOxfordPhrases(entry.PHRASES, '短语', options),
    renderNewOxfordPhrases(entry.PHRASALVERBS, '短语动词', options)
  ].join('');
  const derivatives = asArray(entry.DERIVATIVES)
    .map((item) => asString(item))
    .filter(Boolean);
  const derivativesHtml = derivatives.length
    ? `<div class="phrases-block"><h4>派生词</h4>${derivatives.map((item) => `<p class="raw-line">${richText(item)}</p>`).join('')}</div>`
    : '';
  const usage = asString(entry.USAGE);
  const usageHtml = usage
    ? `<details class="raw-details"><summary>用法说明</summary><p class="raw-line">${richText(usage)}</p></details>`
    : '';
  const origin = asString(entry.ORIGIN);
  const originHtml = origin
    ? `<details class="raw-details"><summary>词源</summary><p class="raw-line">${richText(origin)}</p></details>`
    : '';
  const supplementHtml = supplements.length
    ? `<div class="entry-note">${supplements.map(richText).join(' · ')}</div>`
    : '';
  const body = `${supplementHtml}${groups.join('')}${phrases}${derivativesHtml}${usageHtml}${originHtml}`;
  if (!groups.length && !phrases && !derivativesHtml) return renderUnknown(data);
  return body;
}

export function renderOxfordSources(source, options) {
  const blocks = [];
  if (source.advance) {
    blocks.push(`
      <div class="entry-group oxford-source-block">
        <h4 class="entry-group-title">牛津高阶</h4>
        ${renderOxfordAdvance(source.advance, options)}
      </div>
    `);
  }
  if (source.newOxford) {
    blocks.push(`
      <div class="entry-group oxford-source-block">
        <h4 class="entry-group-title">新牛津</h4>
        ${renderNewOxford(source.newOxford, options)}
      </div>
    `);
  }
  if (blocks.length === 0 && source.data) {
    blocks.push(`
      <div class="entry-group oxford-source-block">
        <h4 class="entry-group-title">英汉双解</h4>
        ${renderOxford(source.data, options)}
      </div>
    `);
  }
  if (blocks.length === 0) return renderUnknown(source);
  return blocks.join('');
}
const RAW_LABELS = {
  definition: '释义',
  definitions: '释义',
  examples: '例句',
  example: '例句',
  labels: '标签',
  label: '标签',
  cefr: 'CEFR',
  phrases: '短语',
  phrase: '短语',
  pos: '词性',
  partOfSpeech: '词性',
  phonetics: '音标',
  bre: '英式音标',
  us: '美式音标',
  name: '音标 / 名称',
  tran: '释义',
  tran_entry: '释义',
  trans: '翻译',
  trs: '释义',
  tr: '释义',
  i: '内容',
  l: '释义',
  w: '单词',
  type: '类型',
  exam: '例句',
  exam_sents: '例句',
  sent: '例句',
  eng_sent: '英文例句',
  chn_sent: '中文例句',
  similar: '近义词',
  'similar-words': '近义词',
  source: '来源',
  url: '链接',
  word: '单词',
  speech: '单词',
  phone: '音标',
  'return-phrase': '原词',
  f: '例句形式',
  he: '汉英',
  eh: '英汉',
  collins_entries: '柯林斯词条',
  super_headword: '分组',
  entries: '条目',
  entry: '条目',
  hwas: '又作',
  basic_entries: '基础信息',
  basic_entry: '基础信息',
  wordforms: '词形',
  wordform: '词形',
  gram: '语法',
  pos_entry: '词性',
  trademark: '商标',
  otherloc: '其他拼写',
  sees: '参见',
  see: '参见',
  seeword: '参见词',
  star: '星级',
  headword: '词条'
};

export function renderUnknown(value, options = {}) {
  let count = 0;
  const maxDepth = options.maxDepth || 6;
  const seen = new WeakSet();

  function labelFor(key) {
    return RAW_LABELS[key] || key;
  }

  function walk(node, depth) {
    count += 1;
    if (count > 180) return '';
    if (node === null || node === undefined) return '';
    if (typeof node === 'string') {
      const text = node.trim();
      if (!text || /^https?:\/\//i.test(text)) return '';
      const shortened = text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
      return `<p class="raw-line">${escapeHtml(shortened)}</p>`;
    }
    if (typeof node === 'number' || typeof node === 'boolean') {
      return `<p class="raw-line">${escapeHtml(node)}</p>`;
    }
    if (typeof node !== 'object') return '';
    if (seen.has(node)) return '';
    if (depth > maxDepth) return `<p class="raw-line">…</p>`;
    seen.add(node);
    if (Array.isArray(node)) {
      const items = node
        .slice(0, 30)
        .map((item) => walk(item, depth + 1))
        .filter(Boolean)
        .map((item) => `<li>${item}</li>`);
      if (items.length === 0) return '';
      return `<ul class="raw-list">${items.join('')}</ul>`;
    }
    const rows = [];
    for (const [key, child] of Object.entries(node).slice(0, 30)) {
      if (['audio', 'GBPhone', 'USPhone'].includes(key)) continue;
      const rendered = walk(child, depth + 1);
      if (!rendered) continue;
      rows.push(`<div class="raw-group"><div class="raw-key">${escapeHtml(labelFor(key))}</div>${rendered}</div>`);
    }
    return rows.join('');
  }

  const body = walk(value, 0);
  if (!body) {
    return `<details class="raw-details" open><summary>词条详情</summary><p class="raw-line">该词条没有可显示的文本字段。</p></details>`;
  }
  return `<details class="raw-details" open><summary>结构化词条内容</summary>${body}</details>`;
}