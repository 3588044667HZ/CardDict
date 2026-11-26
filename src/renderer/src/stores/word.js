import { defineStore } from 'pinia';
import { ref } from 'vue';
import { useHomeStore } from './home.js';
import { SOURCE_UI } from '../lib/core.js';
import { api } from '../api.js';


export function chooseDefaultTab(detail) {
  for (const id of ['collins', 'enzh', 'wordnet', 'oxford']) {
    if (detail && detail.sources && detail.sources[id] && detail.sources[id].found) return id;
  }
  return 'collins';
}

export const useWordStore = defineStore('word', () => {
  const current = ref(null);
  const error = ref(null);
  const loading = ref(false);
  const tab = ref('collins');
  let sequence = 0;

  async function lookup(rawWord) {
    const word = String(rawWord || '').trim();
    if (!word) return;
    const homeStore = useHomeStore();
    const currentSequence = ++sequence;
    current.value = null;
    error.value = null;
    loading.value = true;
    tab.value = 'collins';
    try {
      const detail = await api.searchWord(word);
      if (currentSequence !== sequence) return;
      if (detail && detail.error) {
        error.value = detail.error;
      } else if (detail) {
        current.value = detail;
        tab.value = chooseDefaultTab(detail);
        if (detail.found) homeStore.addRecent(detail.word);
      }
    } catch (err) {
      if (currentSequence !== sequence) return;
      error.value = err && err.message ? err.message : '查询失败';
    } finally {
      if (currentSequence === sequence) loading.value = false;
    }
  }

  function selectTab(id) {
    if (!SOURCE_UI[id] || !current.value) return;
    tab.value = id;
  }

  function reset() {
    sequence += 1;
    current.value = null;
    error.value = null;
    loading.value = false;
    tab.value = 'collins';
  }

  return { current, error, loading, tab, lookup, selectTab, reset };
});