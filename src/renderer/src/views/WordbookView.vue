<template>
  <div class="page wordbook-page">
    <div class="page-head">
      <div>
        <h1>生词本</h1>
        <p>你的单词卡片保存在本机，可导出为 JSON 备份。</p>
      </div>
      <div class="wb-toolbar-actions">
        <WordbookImportButton button-class="btn btn-ghost" />
        <button class="btn btn-primary" type="button" @click="wordbook.exportFile()">
          <Icon name="download" />导出
        </button>
      </div>
    </div>

    <div class="wb-stats-row">
      <div class="stat-card card accent"><strong>{{ formatCount(stats.total || 0) }}</strong><span>全部生词</span></div>
      <div class="stat-card card"><strong>{{ formatCount(stats.learning || 0) }}</strong><span>学习中</span></div>
      <div class="stat-card card"><strong>{{ formatCount(stats.learned || 0) }}</strong><span>已掌握</span></div>
      <div class="stat-card card"><strong>{{ formatCount(stats.addedThisWeek || 0) }}</strong><span>本周新增</span></div>
    </div>

    <div class="wb-toolbar card">
      <label class="wb-filter-search">
        <Icon name="search" />
        <input
          id="wb-search"
          v-model="wordbook.query"
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="筛选单词或释义"
        >
      </label>
      <div class="segmented" role="group" aria-label="筛选生词">
        <button
          :class="{ 'is-active': wordbook.filter === 'all' }"
          type="button"
          @click="wordbook.filter = 'all'"
        >
          全部
        </button>
        <button
          :class="{ 'is-active': wordbook.filter === 'learning' }"
          type="button"
          @click="wordbook.filter = 'learning'"
        >
          学习中
        </button>
        <button
          :class="{ 'is-active': wordbook.filter === 'learned' }"
          type="button"
          @click="wordbook.filter = 'learned'"
        >
          已掌握
        </button>
      </div>
      <span class="source-count" id="wb-count">{{ filteredWords.length }} 个词</span>
    </div>

    <div id="wb-list">
      <div v-if="filteredWords.length === 0 && wordbook.words.length === 0" class="card wb-page-empty">
        <EmptyState
          icon="book"
          title="生词本还是空的"
          description="在查词页面点按星标收藏单词，或者在每日一词卡片里收藏。你的学习卡片会保存在本机。"
        >
          <template #actions>
            <button class="btn btn-primary" type="button" @click="search.focusSearch()">
              <Icon name="search" />去查第一个词
            </button>
          </template>
        </EmptyState>
      </div>

      <div v-else-if="filteredWords.length === 0" class="card wb-page-empty">
        <EmptyState
          icon="search"
          title="没有符合筛选条件的词"
          description="换一个关键词，或切换到「全部」查看所有生词。"
        >
          <template #actions>
            <button class="btn btn-ghost" type="button" @click="wordbook.filter = 'all'">
              显示全部
            </button>
          </template>
        </EmptyState>
      </div>

      <div v-else class="word-cards">
        <article
          v-for="item in filteredWords"
          :key="item.word"
          class="word-card card card-hover"
          :class="{ 'is-learned': Boolean(item.learnedAt) }"
        >
          <div class="word-card-head">
            <button class="word-card-word" type="button" @click="openWord(item.word)">
              {{ item.word }}
            </button>
            <span v-if="item.learnedAt" class="learned-chip"><Icon name="check" />已掌握</span>
          </div>
          <p class="word-card-gloss">{{ item.gloss ? item.gloss : '暂无中文释义，点开词条查看详情。' }}</p>
          <div class="word-card-foot">
            <span class="word-card-date">添加于 {{ formatDate(item.addedAt) }}</span>
            <button class="text-link" type="button" @click="wordbook.toggleLearned(item.word)">
              {{ item.learnedAt ? '标记未掌握' : '标记已掌握' }}
            </button>
            <button class="text-link danger" type="button" @click="wordbook.removeWord(item.word)">
              <Icon name="trash" />移除
            </button>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import Icon from '../components/Icon.vue';
import EmptyState from '../components/EmptyState.vue';
import WordbookImportButton from '../components/WordbookImportButton.vue';
import { formatCount, formatDate } from '../lib/core.js';
import { useWordbookStore } from '../stores/wordbook.js';
import { useSearchStore } from '../stores/search.js';
import { useOpenWord } from '../composables/useAppNavigation.js';

const wordbook = useWordbookStore();
const search = useSearchStore();
const openWord = useOpenWord();

const stats = computed(() => wordbook.stats);
const filteredWords = computed(() => wordbook.filteredWords);
</script>