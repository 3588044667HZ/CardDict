import { defineStore } from 'pinia';
import { ref } from 'vue';
import { useToastStore } from './toast.js';
import { api } from '../api.js';


export const useSourcesStore = defineStore('sources', () => {
  const sources = ref([]);
  let unsubscribe = null;
  let pollTimer = null;

  function setList(list) {
    if (Array.isArray(list)) sources.value = list;
  }

  function needsUpdate() {
    return sources.value.some(
      (source) =>
        source.id === 'oxford' &&
        (source.loading || (source.available && !source.loaded))
    );
  }

  function stopWatching() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startWatching() {
    stopWatching();
    if (!needsUpdate()) return;
    pollTimer = setInterval(async () => {
      await refresh();
      if (!needsUpdate()) stopWatching();
    }, 4000);
  }

  function byId(id) {
    return sources.value.find((source) => source.id === id) || null;
  }

  async function refresh() {
    if (!api) return;
    try {
      const statuses = await api.sources.status();
      setList(statuses);
      startWatching();
    } catch {}
  }

  async function refreshNow() {
    const toast = useToastStore();
    try {
      const statuses = await api.sources.refresh();
      if (Array.isArray(statuses)) setList(statuses);
      startWatching();
      toast.show('词典状态已刷新');
    } catch {
      toast.show('刷新词典状态失败', { type: 'error' });
    }
  }

  function subscribe() {
    startWatching();
  }

  function dispose() {
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    stopWatching();
  }

  return { sources, setList, byId, refresh, refreshNow, subscribe, dispose };
});