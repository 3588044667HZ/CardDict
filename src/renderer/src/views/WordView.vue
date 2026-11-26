<template>
  <div class="page detail-page">
    <div class="detail-top">
      <button class="back-button" type="button" @click="goBack">
        <Icon name="arrowLeft" /> {{ backLabel }}
      </button>
      <div class="breadcrumb">词典 / <strong>{{ displayWord }}</strong></div>
    </div>

    <div v-if="word.error" class="card">
      <EmptyState
        icon="alert"
        title="查询没有完成"
        :description="word.error || '词典读取失败，请稍后重试。'"
      >
        <template #actions>
          <button class="btn btn-primary" type="button" @click="retry">
            <Icon name="refresh" />重新查询
          </button>
          <button class="btn btn-ghost" type="button" @click="goBack">
            <Icon name="arrowLeft" />返回
          </button>
        </template>
      </EmptyState>
    </div>

    <div v-else-if="!word.current" class="card">
      <div class="page-loading">
        <div class="spinner"></div>
        <p>正在翻阅词典…</p>
      </div>
    </div>

    <template v-else>
      <WordHeader
        :detail="word.current"
        :saved="saved"
        @toggle-saved="toggleSaved"
        @open-word="openWord"
      />

      <template v-if="word.current.found">
        <SourceTabs
          :sources="word.current.sources"
          :active="word.tab"
          @select="word.selectTab"
        />
        <section class="tab-panel card" id="tab-panel">
          <EntryContent :detail="word.current" :source-id="word.tab" />
        </section>
      </template>

      <section v-else class="tab-panel card">
        <EmptyState
          icon="search"
          title="没有找到这个词"
          :description="`「${word.current.query || word.current.word}」暂时没有出现在已安装的词典中。检查拼写，或换一个词试试。`"
        >
          <template #actions>
            <button class="btn btn-primary" type="button" @click="search.focusSearch()">
              <Icon name="search" />重新搜索
            </button>
            <button class="btn btn-ghost" type="button" @click="navigate('home')">
              <Icon name="arrowLeft" />回到首页
            </button>
          </template>
        </EmptyState>
        <div v-if="related.length > 0" class="related-block">
          <h3>你也许想查</h3>
          <div class="related-chips">
            <button
              v-for="item in related"
              :key="item"
              class="related-chip"
              type="button"
              @click="openWord(item)"
            >
              {{ item }}
            </button>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import Icon from '../components/Icon.vue';
import EmptyState from '../components/EmptyState.vue';
import WordHeader from '../components/WordHeader.vue';
import SourceTabs from '../components/SourceTabs.vue';
import EntryContent from '../components/EntryContent.vue';
import { useWordStore } from '../stores/word.js';
import { useWordbookStore } from '../stores/wordbook.js';
import { useSearchStore } from '../stores/search.js';
import { useNavigationStore } from '../stores/navigation.js';
import { useOpenWord, useNavigate } from '../composables/useAppNavigation.js';

const route = useRoute();
const word = useWordStore();
const wordbook = useWordbookStore();
const search = useSearchStore();
const navigation = useNavigationStore();
const openWord = useOpenWord();
const navigate = useNavigate();

const routeWord = computed(() => {
  const value = route.params.word;
  return String(Array.isArray(value) ? value[0] || '' : value || '').trim();
});

const displayWord = computed(
  () => (word.current && word.current.word) || routeWord.value || search.query
);
const backLabel = computed(() => navigation.label());
const related = computed(() =>
  word.current && Array.isArray(word.current.related) ? word.current.related : []
);
const saved = computed(() =>
  word.current ? wordbook.isSaved(word.current.word, word.current.saved) : false
);

function loadFromRoute(value) {
  const clean = String(value || '').trim();
  if (!clean) return;
  search.query = clean;
  word.lookup(clean);
}

watch(routeWord, (value) => loadFromRoute(value), { immediate: true });

function toggleSaved() {
  if (!word.current) return;
  wordbook.toggle(word.current.word, word.current.gloss || '');
}

function retry() {
  word.lookup(routeWord.value || search.query);
}

function goBack() {
  navigate(navigation.returnPage);
}
</script>