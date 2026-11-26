import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { useToastStore } from './toast.js';
import { formatCount } from '../lib/core.js';
import { api } from '../api.js';


function emptyStats() {
  return { total: 0, learned: 0, learning: 0, addedThisWeek: 0 };
}

export const useWordbookStore = defineStore('wordbook', () => {
  const words = ref([]);
  const stats = ref(emptyStats());
  const loaded = ref(false);
  const query = ref('');
  const filter = ref('all');

  const filteredWords = computed(() => {
    const search = query.value.trim().toLowerCase();
    return words.value.filter((item) => {
      if (filter.value === 'learned' && !item.learnedAt) return false;
      if (filter.value === 'learning' && item.learnedAt) return false;
      if (!search) return true;
      return (
        item.word.toLowerCase().includes(search) ||
        String(item.gloss || '').toLowerCase().includes(search)
      );
    });
  });

  function hasWord(word) {
    const lower = String(word || '').toLowerCase();
    if (!lower) return false;
    return words.value.some((item) => item.word.toLowerCase() === lower);
  }

  function applyStats(next) {
    if (next && typeof next === 'object') stats.value = { ...emptyStats(), ...next };
  }

  async function refresh() {
    if (!api) return;
    try {
      const data = await api.wordbook.list();
      if (data && !data.error) {
        words.value = Array.isArray(data.words) ? data.words : [];
        applyStats(data.stats);
        loaded.value = true;
      }
    } catch {}
  }

  async function toggle(word, gloss = '') {
    const toast = useToastStore();
    const clean = String(word || '').trim();
    if (!clean) return;
    const saved = hasWord(clean);
    try {
      if (saved) {
        const response = await api.wordbook.remove(clean);
        if (!response || response.error) {
          throw new Error(response && response.error ? response.error : '移除失败');
        }
        const item = response.result && response.result.item;
        await refresh();
        toast.show('已从生词本移除', {
          actionLabel: '撤销',
          onAction: async () => {
            if (item) await api.wordbook.restore(item);
            await refresh();
          }
        });
      } else {
        const response = await api.wordbook.add(clean, gloss);
        if (!response || response.error) {
          throw new Error(response && response.error ? response.error : '收藏失败');
        }
        await refresh();
        toast.show('已加入生词本');
      }
    } catch (error) {
      toast.show(error.message || '操作失败', { type: 'error' });
    }
  }

  async function removeWord(word) {
    const toast = useToastStore();
    const item = words.value.find((entry) => entry.word.toLowerCase() === String(word).toLowerCase());
    if (!item) return;
    try {
      const response = await api.wordbook.remove(item.word);
      if (!response || response.error) {
        throw new Error(response && response.error ? response.error : '移除失败');
      }
      await refresh();
      const removed = response.result && response.result.item ? response.result.item : item;
      toast.show(`已移除 ${item.word}`, {
        actionLabel: '撤销',
        onAction: async () => {
          await api.wordbook.restore(removed);
          await refresh();
        }
      });
    } catch (error) {
      toast.show(error.message || '移除失败', { type: 'error' });
    }
  }

  async function toggleLearned(word) {
    const toast = useToastStore();
    const item = words.value.find((entry) => entry.word.toLowerCase() === String(word).toLowerCase());
    if (!item) return;
    const nextLearned = !item.learnedAt;
    try {
      await api.wordbook.setLearned(item.word, nextLearned);
      await refresh();
      toast.show(nextLearned ? '已标记为掌握' : '已取消掌握');
    } catch {
      toast.show('更新学习状态失败', { type: 'error' });
    }
  }

  async function exportFile() {
    const toast = useToastStore();
    try {
      const result = await api.wordbook.exportFile();
      if (!result || result.saved === false) {
        if (result && result.error) toast.show(result.error, { type: 'error' });
        return;
      }
      toast.show('已导出生词本');
    } catch {
      toast.show('导出生词本失败', { type: 'error' });
    }
  }

  async function importWords(words) {
    const toast = useToastStore();
    try {
      const result = await api.wordbook.importWords(words);
      if (!result || result.imported === false) {
        throw new Error(result && result.error ? result.error : '导入生词本失败');
      }
      await refresh();
      toast.show(`已导入 ${formatCount(result.added || 0)} 个新词，跳过 ${formatCount(result.skipped || 0)} 个重复词`);
      return true;
    } catch (error) {
      toast.show(error && error.message ? error.message : '导入生词本失败', { type: 'error' });
      return false;
    }
  }

  function isSaved(word, fallback = false) {
    if (!loaded.value) return Boolean(fallback);
    return hasWord(word);
  }

  return {
    words,
    stats,
    loaded,
    query,
    filter,
    filteredWords,
    hasWord,
    isSaved,
    refresh,
    toggle,
    removeWord,
    toggleLearned,
    exportFile,
    importWords
  };
});