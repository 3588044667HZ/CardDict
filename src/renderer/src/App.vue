<template>
  <div class="app-shell">
    <Sidebar />
    <div class="workspace">
      <Topbar />
      <main class="view" id="view" tabindex="-1" ref="viewEl">
        <div v-if="!apiAvailable" class="page">
          <div class="card">
            <EmptyState
              icon="alert"
              title="无法连接应用主进程"
              description="请通过 CardDict 桌面应用或局域网地址访问。"
            />
          </div>
        </div>
        <router-view v-else />
      </main>
    </div>
  </div>
  <ToastHost />
  <ModalHost />
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';
import { useRoute } from 'vue-router';
import Sidebar from './components/Sidebar.vue';
import Topbar from './components/Topbar.vue';
import ToastHost from './components/ToastHost.vue';
import ModalHost from './components/ModalHost.vue';
import EmptyState from './components/EmptyState.vue';
import { useSettingsStore } from './stores/settings.js';
import { useWordbookStore } from './stores/wordbook.js';
import { useSourcesStore } from './stores/sources.js';
import { useHomeStore } from './stores/home.js';
import { useWordStore } from './stores/word.js';
import { useNavigationStore } from './stores/navigation.js';
import { useModalStore } from './stores/modal.js';

const route = useRoute();
const settings = useSettingsStore();
const wordbook = useWordbookStore();
const sources = useSourcesStore();
const home = useHomeStore();
const word = useWordStore();
const navigation = useNavigationStore();
const modal = useModalStore();

const viewEl = ref(null);
const apiAvailable =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'http:' || window.location.protocol === 'https:');

watch(
  () => route.name,
  (name) => {
    if (['home', 'wordbook', 'settings'].includes(name)) navigation.setReturnPage(name);
  },
  { immediate: true }
);

watch(
  () => route.fullPath,
  async () => {
    await nextTick();
    if (viewEl.value) viewEl.value.scrollTop = 0;
  }
);

watchEffect(() => {
  document.title =
    route.name === 'word' && word.current
      ? `${word.current.word} · 卡片词典`
      : '卡片词典 CardDict';
});

function onKeydown(event) {
  if (event.key !== 'Escape') return;
  if (modal.current) modal.closeActive(false);
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  if (!apiAvailable) return;
  sources.subscribe();
  settings.init();
  wordbook.refresh();
  sources.refresh();
  home.load();
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  sources.dispose();
});
</script>