<template>
  <header class="topbar">
    <div class="topbar-search">
      <div class="search-wrap" id="search-wrap" ref="wrapEl">
        <Icon name="search" class-name="search-icon" />
        <input
          id="search-input"
          ref="inputEl"
          class="search-input"
          type="text"
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          placeholder="输入英文单词，如 serendipity"
          aria-label="搜索单词"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="open ? 'true' : 'false'"
          :aria-activedescendant="activeIndex >= 0 ? `suggestion-${activeIndex}` : undefined"
          aria-controls="suggestions"
          :value="search.query"
          @input="onInput"
          @keydown="onKeydown"
          @focus="onFocus"
        >
        <button
          v-if="search.query"
          class="search-clear"
          id="search-clear"
          type="button"
          title="清空"
          aria-label="清空搜索"
          @click="clearSearch"
        >
          <Icon name="x" />
        </button>
        <kbd class="search-kbd">Ctrl K</kbd>
        <div
          v-if="open"
          class="suggestions"
          id="suggestions"
          role="listbox"
          ref="suggestionsEl"
          @mousedown.prevent
        >
          <div v-if="suggestions.length === 0" class="suggestion-empty">
            没有以「{{ displayedQuery }}」开头的单词<br>按 Enter 直接查询
          </div>
          <template v-else>
            <button
              v-for="(item, index) in suggestions"
              :id="`suggestion-${index}`"
              :key="item.word"
              class="suggestion"
              :class="{ 'is-active': index === activeIndex }"
              type="button"
              role="option"
              @click="pick(index)"
            >
              <span class="suggestion-mark">{{ mark(item.word) }}</span>
              <span class="suggestion-main">
                <span class="suggestion-word">{{ item.word }}</span>
                <span v-if="item.gloss" class="suggestion-gloss">{{ item.gloss }}</span>
              </span>
              <span class="suggestion-enter">查询</span>
            </button>
          </template>
        </div>
      </div>
    </div>
    <div class="topbar-actions">
      <button
        class="icon-button"
        id="quick-theme"
        type="button"
        :title="themeTitle"
        :aria-label="themeTitle"
        @click="toggleTheme"
      >
        <Icon name="moon" class-name="icon-moon" />
        <Icon name="sun" class-name="icon-sun" />
      </button>
    </div>
  </header>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import Icon from './Icon.vue';
import { useSearchStore } from '../stores/search.js';
import { useSettingsStore } from '../stores/settings.js';
import { useModalStore } from '../stores/modal.js';
import { useOpenWord } from '../composables/useAppNavigation.js';
import { api } from '../api.js';


const route = useRoute();
const search = useSearchStore();
const settings = useSettingsStore();
const modal = useModalStore();
const openWord = useOpenWord();

const inputEl = ref(null);
const wrapEl = ref(null);
const suggestionsEl = ref(null);
const suggestions = ref([]);
const activeIndex = ref(-1);
const open = ref(false);
const displayedQuery = ref('');

let timer = null;
let sequence = 0;

const themeTitle = computed(() =>
  settings.resolvedTheme === 'dark' ? '切换到浅色主题' : '切换到深色主题'
);

function mark(word) {
  return String(word || '').charAt(0).toUpperCase();
}

function hide() {
  if (timer) clearTimeout(timer);
  timer = null;
  suggestions.value = [];
  activeIndex.value = -1;
  open.value = false;
}

async function run(query) {
  if (!api) return;
  const clean = String(query || '').trim();
  if (!clean) {
    hide();
    return;
  }
  const currentSequence = ++sequence;
  try {
    const items = await api.suggest(clean);
    if (currentSequence !== sequence) return;
    if (search.query.trim() !== clean) return;
    suggestions.value = Array.isArray(items) ? items : [];
    displayedQuery.value = clean;
    activeIndex.value = -1;
    open.value = true;
  } catch {}
}

function schedule() {
  if (timer) clearTimeout(timer);
  const query = search.query.trim();
  if (!query) {
    hide();
    return;
  }
  timer = setTimeout(() => run(query), 150);
}

function onInput(event) {
  search.query = event.target.value;
  schedule();
}

function onFocus() {
  if (search.query.trim()) run(search.query.trim());
}

function focusInput() {
  if (!inputEl.value) return;
  inputEl.value.focus();
  inputEl.value.select();
}

function moveSuggestion(delta) {
  if (!open.value || suggestions.value.length === 0) return;
  const length = suggestions.value.length;
  if (activeIndex.value < 0) {
    activeIndex.value = delta > 0 ? 0 : length - 1;
  } else {
    activeIndex.value = (activeIndex.value + delta + length) % length;
  }
  nextTick(() => {
    const active = suggestionsEl.value && suggestionsEl.value.querySelector(`#suggestion-${activeIndex.value}`);
    if (active) active.scrollIntoView({ block: 'nearest' });
  });
}

function pick(index) {
  const item = suggestions.value[index];
  if (!item) return;
  search.query = item.word;
  hide();
  openWord(item.word);
}

function submit() {
  const word = search.query.trim();
  if (!word) {
    focusInput();
    return;
  }
  hide();
  openWord(word);
}

function clearSearch() {
  search.query = '';
  hide();
  focusInput();
}

function onKeydown(event) {
  if (event.isComposing) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (!open.value && search.query.trim()) {
      if (timer) clearTimeout(timer);
      run(search.query.trim());
    } else {
      moveSuggestion(1);
    }
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveSuggestion(-1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (activeIndex.value >= 0 && suggestions.value[activeIndex.value]) {
      pick(activeIndex.value);
    } else {
      submit();
    }
  } else if (event.key === 'Escape') {
    if (modal.current) return;
    hide();
  }
}

function onDocumentKeydown(event) {
  const modifier = event.ctrlKey || event.metaKey;
  if (!modifier) return;
  const key = event.key.toLowerCase();
  if (key !== 'k' && key !== 'f') return;
  if (modal.current) return;
  event.preventDefault();
  focusInput();
  if (search.query.trim()) run(search.query.trim());
}

function onDocumentMousedown(event) {
  if (!wrapEl.value) return;
  if (!wrapEl.value.contains(event.target)) hide();
}

function toggleTheme() {
  settings.update({ theme: settings.resolvedTheme === 'dark' ? 'light' : 'dark' });
}

watch(
  () => search.focusRequest,
  () => {
    focusInput();
    if (search.query.trim()) run(search.query.trim());
  }
);

watch(
  () => route.fullPath,
  () => hide()
);

onMounted(() => {
  document.addEventListener('keydown', onDocumentKeydown);
  document.addEventListener('mousedown', onDocumentMousedown);
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onDocumentKeydown);
  document.removeEventListener('mousedown', onDocumentMousedown);
  if (timer) clearTimeout(timer);
});
</script>