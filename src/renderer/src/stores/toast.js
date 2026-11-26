import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useToastStore = defineStore('toast', () => {
  const items = ref([]);
  const timers = new Map();
  let sequence = 0;

  function clearTimer(item) {
    const timer = timers.get(item.id);
    if (timer) {
      clearTimeout(timer);
      timers.delete(item.id);
    }
  }

  function remove(item) {
    clearTimer(item);
    const index = items.value.findIndex((entry) => entry.id === item.id);
    if (index >= 0) items.value.splice(index, 1);
  }

  function dismiss(item) {
    if (item.leaving) return;
    item.leaving = true;
    clearTimer(item);
    setTimeout(() => remove(item), 190);
  }

  function schedule(item, duration) {
    clearTimer(item);
    if (duration <= 0) return;
    timers.set(
      item.id,
      setTimeout(() => dismiss(item), duration)
    );
  }

  function show(message, options = {}) {
    const item = {
      id: ++sequence,
      message: String(message || ''),
      type: options.type || 'success',
      actionLabel: options.actionLabel || '',
      onAction: typeof options.onAction === 'function' ? options.onAction : null,
      leaving: false
    };
    while (items.value.length >= 4) {
      remove(items.value[0]);
    }
    items.value.push(item);
    schedule(item, options.duration || 3200);
    return item;
  }

  function pause(item) {
    clearTimer(item);
  }

  function resume(item) {
    if (item.leaving) return;
    schedule(item, 1600);
  }

  async function runAction(item) {
    dismiss(item);
    try {
      if (item.onAction) await item.onAction();
    } catch {}
  }

  return { items, show, dismiss, pause, resume, runAction };
});