'use strict';

const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { DatDictionary } = require(path.join(__dirname, '..', 'src', 'core', 'dat-parser.js'));

const dictDir = path.join(__dirname, '..', 'resources', 'dicts');
const requiredDataFiles = [
  'collins.dat',
  'enzh-CN.dat',
  'ee.dat',
  'oxford_advance.dat',
  'newoxford.dat'
].map((name) => path.join(dictDir, name));
const missingDataFiles = requiredDataFiles.filter((file) => !fs.existsSync(file));
if (missingDataFiles.length > 0) {
  console.log('CardDict parser verification skipped: dictionary data is not present.');
  console.log('Place these files in resources/dicts to run the data tests:');
  for (const file of missingDataFiles) console.log(`  - ${path.basename(file)}`);
  console.log('This is expected in a clean clone because dictionary data is not part of the open-source repository.');
  process.exit(0);
}
const collins = new DatDictionary(path.join(dictDir, 'collins.dat'));
const enzh = new DatDictionary(path.join(dictDir, 'enzh-CN.dat'));
const wordnet = new DatDictionary(path.join(dictDir, 'ee.dat'));
const oxfordAdvance = new DatDictionary(path.join(dictDir, 'oxford_advance.dat'));
const oxfordNew = new DatDictionary(path.join(dictDir, 'newoxford.dat'));

function preview(text, length = 160) {
  const compact = String(text).replace(/\s+/g, ' ');
  return compact.length > length ? `${compact.slice(0, length)}...` : compact;
}

console.log('CardDict parser verification');
console.log('===========================');

console.time('Collins meta');
const collinsMeta = collins.getMeta();
console.timeEnd('Collins meta');
console.log(`Collins: ${collinsMeta.numWords.toLocaleString()} words, ${collinsMeta.sectionCount} sections, ${(collinsMeta.fileSize / 1024 / 1024).toFixed(1)} MB`);
assert.strictEqual(collinsMeta.numWords, 78810);
assert.strictEqual(collinsMeta.sectionCount, 829);

console.log('\n[1] Collins lookups');
for (const word of ['hello', 'run', 'beautiful']) {
  const started = process.hrtime.bigint();
  const result = collins.lookup(word);
  const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
  assert(result, `Collins missing ${word}`);
  assert(result.data && result.data.collins, `Collins JSON shape invalid for ${word}`);
  const entries = result.data.collins.collins_entries || [];
  assert(entries.length > 0, `Collins has no collins_entries for ${word}`);
  const previewText = preview(result.raw);
  console.log(`  ${word} -> ${result.word} | raw JSON ${result.length} bytes | ${elapsed.toFixed(1)} ms | section "${result.section}"`);
  console.log(`    ${previewText}`);
}
const helloCollins = collins.lookup('hello');
assert.strictEqual(helloCollins.word, 'hello');
assert(helloCollins.raw.includes('phonetic'));

console.log('\n[2] English-Chinese lookups');
console.time('enzh meta');
const enzhMeta = enzh.getMeta();
console.timeEnd('enzh meta');
console.log(`English-Chinese: ${enzhMeta.numWords.toLocaleString()} words, ${enzhMeta.sectionCount} sections, ${(enzhMeta.fileSize / 1024 / 1024).toFixed(1)} MB`);
assert.strictEqual(enzhMeta.numWords, 1373830);
for (const word of ['hello', 'love']) {
  const result = enzh.lookup(word);
  assert(result, `English-Chinese missing ${word}`);
  assert(result.data && result.data.eh && Array.isArray(result.data.eh.trs), `English-Chinese JSON shape invalid for ${word}`);
  assert(result.data.eh.trs.length > 0);
  console.log(`  ${word} -> ${result.word} | raw JSON ${result.length} bytes | ${result.data.eh.ukphone || '-'} / ${result.data.eh.usphone || '-'}`);
  for (const item of result.data.eh.trs.slice(0, 4)) console.log(`    ${item.i}`);
}
const chinese = enzh.lookup('挤兑');
assert(chinese && chinese.data.he && chinese.data.he.trans, 'Chinese reverse lookup failed');
console.log(`  挤兑 -> ${chinese.word} | Chinese-English ${JSON.stringify(chinese.data.he.trans)}`);

console.log('\n[3] WordNet lookups');
const wordnetMeta = wordnet.getMeta();
console.log(`WordNet: ${wordnetMeta.numWords.toLocaleString()} words, ${wordnetMeta.sectionCount} sections, ${(wordnetMeta.fileSize / 1024 / 1024).toFixed(1)} MB`);
assert.strictEqual(wordnetMeta.numWords, 72305);
for (const word of ['hello', 'run', 'beautiful']) {
  const result = wordnet.lookup(word);
  assert(result, `WordNet missing ${word}`);
  assert(result.data && result.data.ee && result.data.ee.word, `WordNet JSON shape invalid for ${word}`);
  assert(Array.isArray(result.data.ee.word.trs));
  console.log(`  ${word} -> ${result.word} | raw JSON ${result.length} bytes | ${result.data.ee.word.trs.length} part(s) of speech`);
  const first = result.data.ee.word.trs[0];
  const firstDefinition = first && first.tr && first.tr[0] && first.tr[0].l && first.tr[0].l.i;
  if (firstDefinition) console.log(`    ${first.pos || ''} ${firstDefinition}`);
}

console.log('\n[4] Full Oxford .dat sources (type 0x1304 obfuscation)');
for (const [label, dictionary, expectedCount] of [
  ['Oxford Advanced', oxfordAdvance, 43156],
  ['New Oxford', oxfordNew, 92526]
]) {
  const meta = dictionary.getMeta();
  console.log(`  ${label}: ${meta.numWords.toLocaleString()} words, ${meta.sectionCount} sections, ${(meta.fileSize / 1024 / 1024).toFixed(1)} MB, type 0x${meta.type.toString(16)}`);
  assert.strictEqual(meta.numWords, expectedCount);
  for (const word of ['hello', 'run', 'beautiful', 'apple']) {
    const result = dictionary.lookup(word);
    assert(result, `${label} missing ${word}`);
    assert(result.data && Array.isArray(result.data.wordList), `${label} JSON shape invalid for ${word}`);
    assert(result.data.wordList.length > 0);
    console.log(`    ${word} -> raw JSON ${result.length} bytes`);
  }
}

console.log('\n[5] Case-insensitive lookup, misses and autocomplete');
assert.strictEqual(collins.lookup('HELLO').word, 'hello');
assert.strictEqual(enzh.lookup('Hello').word, 'hello');
assert.strictEqual(collins.lookup('zzzzzznotaword'), null);
assert.deepStrictEqual(collins.suggest('zzzzzznotaword', 5), []);
const collinsSuggest = collins.suggest('hell', 12);
console.log(`  Collins suggest("hell", 12) -> ${JSON.stringify(collinsSuggest)}`);
assert.strictEqual(collinsSuggest[0], 'hell');
const helloSuggest = collins.suggest('hello', 6);
console.log(`  Collins suggest("hello", 6) -> ${JSON.stringify(helloSuggest)}`);
assert(helloSuggest.includes('hello'));
const enzhSuggest = enzh.suggest('hello', 6);
console.log(`  English-Chinese suggest("hello", 6) -> ${JSON.stringify(enzhSuggest)}`);
assert(enzhSuggest.includes('hello'));
const crossSection = collins.suggest('abed', 4);
console.log(`  Cross-section suggest("abed", 4) -> ${JSON.stringify(crossSection)}`);
assert(crossSection.includes('abed'));

console.log('\n[6] Cache warm lookup');
const started = process.hrtime.bigint();
const warm = collins.lookup('hello');
const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
assert.strictEqual(warm.word, 'hello');
console.log(`  Cached Collins lookup: ${elapsed.toFixed(3)} ms`);

console.log('\nAll parser tests passed.');
