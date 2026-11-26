<template>
  <span class="import-wordbook-wrap">
    <button :class="buttonClass" type="button" @click="openPicker">
      <Icon name="upload" />导入
    </button>
    <input
      ref="inputEl"
      class="visually-hidden"
      type="file"
      accept="application/json,.json"
      tabindex="-1"
      aria-hidden="true"
      @change="onChange"
    >
  </span>
</template>

<script setup>
import { ref } from 'vue';
import Icon from './Icon.vue';
import { useWordbookStore } from '../stores/wordbook.js';
import { useToastStore } from '../stores/toast.js';

defineProps({
  buttonClass: { type: String, default: 'btn btn-ghost' }
});

const wordbook = useWordbookStore();
const toast = useToastStore();
const inputEl = ref(null);

function openPicker() {
  if (inputEl.value) {
    inputEl.value.value = '';
    inputEl.value.click();
  }
}

async function onChange(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const words = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.words) ? parsed.words : null;
    if (!words) {
      toast.show('文件中没有可导入的 words 数组', { type: 'error' });
      return;
    }
    await wordbook.importWords(words);
  } catch (error) {
    toast.show(error && error.message ? error.message : '导入生词本失败', { type: 'error' });
  } finally {
    event.target.value = '';
  }
}
</script>