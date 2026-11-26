import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useToastStore } from './toast.js';
import { api } from '../api.js';

const media = window.matchMedia('(prefers-color-scheme: dark)');

export const useSettingsStore = defineStore('settings', () => {
  const theme = ref('system');
  const fontSize = ref('medium');
  const suggestionsZh = ref(true);
  const showExamples = ref(true);
  const ttsProvider = ref('system');
  const info = ref(null);
  const loaded = ref(false);

  const resolvedTheme = computed(() =>
    theme.value === 'system' ? (media.matches ? 'dark' : 'light') : theme.value
  );

  function applyAppearance() {
    document.documentElement.dataset.theme = resolvedTheme.value;
    document.documentElement.dataset.size = fontSize.value;
  }

  watch([resolvedTheme, fontSize], applyAppearance, { immediate: true });

  media.addEventListener('change', () => {
    if (theme.value === 'system') applyAppearance();
  });

  function assign(settings) {
    if (!settings || typeof settings !== 'object') return;
    if (settings.theme) theme.value = settings.theme;
    if (settings.fontSize) fontSize.value = settings.fontSize;
    if (typeof settings.suggestionsZh === 'boolean') suggestionsZh.value = settings.suggestionsZh;
    if (typeof settings.showExamples === 'boolean') showExamples.value = settings.showExamples;
    if (typeof settings.ttsProvider === 'string' && settings.ttsProvider.trim()) ttsProvider.value = settings.ttsProvider.trim();
  }

  async function init() {
    if (!api) return;
    const toast = useToastStore();
    try {
      const [settings, appInfo] = await Promise.all([api.settings.get(), api.info()]);
      if (settings && !settings.error) assign(settings);
      info.value = appInfo || null;
    } catch {
      toast.show('应用设置加载失败', { type: 'error' });
    }
    loaded.value = true;
    applyAppearance();
  }

  async function update(patch) {
    const toast = useToastStore();
    try {
      const settings = await api.settings.update(patch);
      if (settings && !settings.error) assign(settings);
      applyAppearance();
      return true;
    } catch {
      toast.show('设置保存失败', { type: 'error' });
      return false;
    }
  }

  return {
    theme,
    fontSize,
    suggestionsZh,
    showExamples,
    ttsProvider,
    info,
    loaded,
    resolvedTheme,
    applyAppearance,
    init,
    update
  };
});