import { defineStore } from 'pinia';
import { ref } from 'vue';
import { useSourcesStore } from './sources.js';
import { useToastStore } from './toast.js';
import { api } from '../api.js';


export const useHomeStore = defineStore('home', () => {
  const home = ref(null);
  const loading = ref(false);
  const error = ref(null);

  async function load(force = false) {
    if (!api) return;
    if (loading.value) return;
    if (home.value && !force) return;
    const toast = useToastStore();
    const sourcesStore = useSourcesStore();
    loading.value = true;
    error.value = null;
    try {
      const data = await api.homeData();
      if (data && data.error) {
        if (home.value) toast.show(data.error, { type: 'error' });
        else error.value = data.error;
      } else if (data) {
        home.value = data;
        if (Array.isArray(data.sources)) sourcesStore.setList(data.sources);
      }
    } catch (err) {
      const message = err && err.message ? err.message : '首页数据加载失败';
      if (home.value) toast.show(message, { type: 'error' });
      else error.value = message;
    } finally {
      loading.value = false;
    }
  }

  function addRecent(word) {
    if (!home.value || !word) return;
    const lower = String(word).toLowerCase();
    const items = Array.isArray(home.value.recent) ? home.value.recent : [];
    home.value.recent = [
      { word, at: new Date().toISOString() },
      ...items.filter((item) => item.word.toLowerCase() !== lower)
    ].slice(0, 6);
  }

  async function clearHistory() {
    try {
      await api.history.clear();
      if (home.value) home.value.recent = [];
    } catch {
      throw new Error('清空历史失败');
    }
  }

  return { home, loading, error, load, addRecent, clearHistory };
});