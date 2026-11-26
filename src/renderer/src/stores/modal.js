import { defineStore } from 'pinia';
import { ref } from 'vue';
import { escapeHtml } from '../lib/core.js';
import { api } from '../api.js';


export const useModalStore = defineStore('modal', () => {
  const current = ref(null);

  function open(config) {
    return new Promise((resolve) => {
      if (current.value) {
        const previous = current.value;
        current.value = null;
        previous.resolve(false);
      }
      current.value = {
        title: config.title || '',
        description: config.description || '',
        body: config.body || '',
        bodyClass: config.bodyClass || '',
        cancelValue: config.cancelValue === undefined ? false : config.cancelValue,
        actions: Array.isArray(config.actions) ? config.actions : [],
        resolve
      };
    });
  }

  function finish(value) {
    const modal = current.value;
    if (!modal) return;
    current.value = null;
    modal.resolve(value);
  }

  function closeActive(value = false) {
    finish(value);
  }

  function confirm(title, message, options = {}) {
    return open({
      title,
      description: message,
      cancelValue: false,
      actions: [
        { label: options.cancelLabel || '取消', value: false, kind: 'ghost' },
        {
          label: options.confirmLabel || '确定',
          value: true,
          kind: options.danger ? 'danger' : 'primary',
          autofocus: true
        }
      ]
    });
  }

  async function showLicense() {
    let text = 'MIT License\n\nCopyright (c) 2026 CardDict Contributors';
    try {
      const result = api ? await api.license() : null;
      if (result && result.text) text = result.text;
    } catch {}
    return open({
      title: 'MIT 许可证',
      description: 'CardDict 应用代码的许可协议。词典内容不在此授权范围内。',
      body: escapeHtml(text),
      bodyClass: 'license-body',
      actions: [{ label: '关闭', value: true, kind: 'primary', autofocus: true }]
    });
  }

  return { current, open, finish, closeActive, confirm, showLicense };
});