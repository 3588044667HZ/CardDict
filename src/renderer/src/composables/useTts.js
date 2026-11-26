import { DEFAULT_TTS_PROVIDER, getTtsProvider, getTtsProviders } from '../tts/index.js';
import { useSettingsStore } from '../stores/settings.js';
import { useToastStore } from '../stores/toast.js';

export function availableTtsProviders() {
  return getTtsProviders();
}

function fallbackToSystem(provider, word, accent, toast) {
  if (provider && provider.id !== 'system') {
    const system = getTtsProvider('system');
    if (system) {
      try {
        system.cancel();
        const result = system.speak(word, { accent });
        if (result && typeof result.catch === 'function') result.catch(() => {});
        toast.show('当前发音来源不可用，已切换系统语音', { type: 'error' });
        return;
      } catch {}
    }
  }
  toast.show('发音播放失败，请检查语音来源设置', { type: 'error' });
}

export function playAudio(word, type) {
  const clean = String(word || '').trim();
  if (!clean) return;
  const settings = useSettingsStore();
  const toast = useToastStore();
  const provider = getTtsProvider(settings.ttsProvider) || getTtsProvider(DEFAULT_TTS_PROVIDER);
  if (!provider) {
    toast.show('当前没有可用的发音来源', { type: 'error' });
    return;
  }
  const accent = String(type) === '2' ? 'us' : 'uk';
  try {
    if (typeof provider.cancel === 'function') provider.cancel();
    const result = provider.speak(clean, { accent });
    if (result && typeof result.catch === 'function') {
      result.catch((error) => {
        if (error && (error.name === 'AbortError' || error.name === 'NotAllowedError')) return;
        fallbackToSystem(provider, clean, accent, toast);
      });
    }
  } catch {
    fallbackToSystem(provider, clean, accent, toast);
  }
}
