let activeUtterance = null;

function getSynth() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

export default {
  id: 'system',
  label: '系统语音',
  description: '使用操作系统语音合成，默认离线可用',

  speak(text, options = {}) {
    const word = String(text || '').trim();
    if (!word) return Promise.resolve();
    const synth = getSynth();
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      return Promise.reject(new Error('当前系统不支持语音朗读'));
    }
    try {
      synth.cancel();
    } catch {}
    const accent = options.accent === 'us' ? 'en-US' : 'en-GB';
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = accent;
    utterance.rate = 0.92;
    utterance.pitch = 1;
    try {
      const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
      const exact = voices.find((voice) => String(voice.lang || '').toLowerCase() === accent.toLowerCase());
      const fallback = voices.find((voice) => String(voice.lang || '').toLowerCase().startsWith(accent.slice(0, 2)));
      if (exact || fallback) utterance.voice = exact || fallback;
    } catch {}
    activeUtterance = utterance;
    return new Promise((resolve, reject) => {
      utterance.onend = () => {
        if (activeUtterance === utterance) activeUtterance = null;
        resolve();
      };
      utterance.onerror = (event) => {
        if (activeUtterance === utterance) activeUtterance = null;
        const reason = event && event.error;
        if (reason === 'canceled' || reason === 'interrupted') {
          resolve();
          return;
        }
        reject(new Error('系统语音朗读失败'));
      };
      try {
        synth.speak(utterance);
      } catch (error) {
        reject(error);
      }
    });
  },

  cancel() {
    activeUtterance = null;
    const synth = getSynth();
    if (synth) {
      try {
        synth.cancel();
      } catch {}
    }
  }
};
