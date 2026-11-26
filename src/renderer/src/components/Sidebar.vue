<template>
  <aside class="sidebar">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none">
          <rect x="5" y="9" width="29" height="30" rx="6" fill="#ffffff" fill-opacity="0.28" transform="rotate(-8 5 9)"></rect>
          <rect x="12" y="7" width="29" height="32" rx="7" fill="#ffffff"></rect>
          <path d="M19 16h15M19 22h15M19 28h9" stroke="#F03744" stroke-width="2.4" stroke-linecap="round"></path>
        </svg>
      </div>
      <div class="brand-text">
        <strong>卡片词典</strong>
        <span>CardDict</span>
      </div>
    </div>

    <nav class="nav" aria-label="主导航">
      <button
        class="nav-item"
        :class="{ 'is-active': activePage === 'home' }"
        type="button"
        @click="go('home')"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 10.4 12 3.6l8.5 6.8V20a1 1 0 0 1-1 1h-5.1v-6.2h-4.8V21H4.5a1 1 0 0 1-1-1v-9.6Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"></path>
        </svg>
        <span>首页</span>
      </button>
      <button
        class="nav-item"
        :class="{ 'is-active': activePage === 'wordbook' }"
        type="button"
        @click="go('wordbook')"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5.5 4.5h11.8a1.7 1.7 0 0 1 1.7 1.7v13.3H7.2a1.7 1.7 0 0 1-1.7-1.7V4.5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"></path>
          <path d="M5.5 4.5v13.3c0 .9.8 1.7 1.7 1.7h11.8M9 8.5h6.5M9 12h4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>
        </svg>
        <span>生词本</span>
        <em v-if="wordbookTotal > 0" class="nav-badge">{{ wordbookTotal }}</em>
      </button>
      <button
        class="nav-item"
        :class="{ 'is-active': activePage === 'settings' }"
        type="button"
        @click="go('settings')"
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9.7 3.8 10.5 2h3l.8 1.8 2 .8 1.9-.7 2.1 2.1-.7 1.9.8 2 1.8.8v3l-1.8.8-.8 2 .7 1.9-2.1 2.1-1.9-.7-2 .8-.8 1.8h-3l-.8-1.8-2-.8-1.9.7-2.1-2.1.7-1.9-.8-2L2 14.7v-3l1.8-.8.8-2-.7-1.9 2.1-2.1 1.9.7 2-.8Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"></path>
          <circle cx="12" cy="13.2" r="3.4" stroke="currentColor" stroke-width="1.7"></circle>
        </svg>
        <span>设置</span>
      </button>
    </nav>

    <div class="sidebar-foot">
      <div class="offline-pill">
        <span class="status-dot"></span>
        完全离线 · 无广告
      </div>
      <div class="version-line">CardDict <span>{{ version }}</span></div>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useNavigationStore } from '../stores/navigation.js';
import { useSettingsStore } from '../stores/settings.js';
import { useWordbookStore } from '../stores/wordbook.js';
import { useNavigate } from '../composables/useAppNavigation.js';

const route = useRoute();
const navigation = useNavigationStore();
const settings = useSettingsStore();
const wordbook = useWordbookStore();
const navigate = useNavigate();

const activePage = computed(() =>
  route.name === 'word' ? navigation.returnPage : route.name
);
const version = computed(() => (settings.info && settings.info.version) || '1.0.0');
const wordbookTotal = computed(() => wordbook.stats.total || wordbook.words.length || 0);

function go(page) {
  navigate(page);
}
</script>