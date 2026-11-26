<template>
  <div class="page home-page">
    <div v-if="!homeStore.home && !homeStore.error" class="page-loading">
      <div class="spinner"></div>
      <p>正在整理词典卡片…</p>
    </div>

    <div v-else-if="!homeStore.home" class="card">
      <EmptyState
        icon="alert"
        title="首页暂时无法加载"
        :description="homeStore.error || '首页数据加载失败'"
      >
        <template #actions>
          <button class="btn btn-primary" type="button" @click="homeStore.load(true)">
            <Icon name="refresh" />重新加载
          </button>
        </template>
      </EmptyState>
    </div>

    <template v-else>
      <section class="hero-card">
        <div class="hero-inner">
          <div class="hero-eyebrow"><Icon name="sparkles" /> 离线词典 · 卡片式学习</div>
          <h1>把每一个单词，<br>变成一张记得住的卡片。</h1>
          <p>柯林斯、牛津、中文释义与 WordNet 同屏对照。没有广告，没有短视频，只有安静、干净的查词体验。</p>
          <div class="hero-actions">
            <button class="btn-hero" type="button" @click="search.focusSearch()">
              <Icon name="search" /> 开始查词
            </button>
            <button class="btn-hero-ghost" type="button" @click="randomWord">
              <Icon name="refresh" /> 随机一词
            </button>
            <div class="hero-hot">
              <span>试试</span>
              <button class="hero-chip" type="button" @click="openWord('serendipity')">serendipity</button>
              <button class="hero-chip" type="button" @click="openWord('resilience')">resilience</button>
              <button class="hero-chip" type="button" @click="openWord('hello')">hello</button>
            </div>
          </div>
        </div>
      </section>

      <div class="home-grid">
        <section class="daily-card card">
          <div class="daily-top">
            <span class="eyebrow">每日一词</span>
            <span class="daily-date">{{ formatToday() }}</span>
          </div>
          <template v-if="daily">
            <div class="daily-body">
              <div class="daily-main">
                <div class="daily-word">
                  <h2 @click="openWord(daily.word)">{{ daily.word }}</h2>
                  <span
                    v-for="item in dailyPos"
                    :key="item.label"
                    class="pos-chip"
                    :title="item.raw"
                  >
                    {{ item.label }}
                  </span>
                </div>
                <div class="daily-phonetics">
                  <span class="phonetic-item">
                    <span class="phonetic-label">英</span>
                    <span v-if="dailyUk" class="phonetic-text">{{ dailyUk }}</span>
                    <span v-else class="phonetic-empty">暂无音标</span>
                    <AudioButton :word="daily.word" :type="1" />
                  </span>
                  <span class="phonetic-item">
                    <span class="phonetic-label">美</span>
                    <span v-if="dailyUs" class="phonetic-text">{{ dailyUs }}</span>
                    <span v-else class="phonetic-empty">暂无音标</span>
                    <AudioButton :word="daily.word" :type="2" />
                  </span>
                </div>
                <p v-if="shortDefinition" class="daily-def" v-html="richText(shortDefinition)"></p>
                <p v-if="daily.gloss" class="daily-def-zh">{{ daily.gloss }}</p>
                <p v-if="dailyExample" class="daily-example">“{{ dailyExample }}”</p>
              </div>
              <div class="daily-actions">
                <button
                  class="btn"
                  :class="dailySaved ? 'btn-soft is-saved' : 'btn-primary'"
                  type="button"
                  :aria-pressed="dailySaved ? 'true' : 'false'"
                  @click="toggleDaily"
                >
                  <Icon name="star" /><span>{{ dailySaved ? '已收藏' : '收藏' }}</span>
                </button>
                <button class="btn btn-ghost" type="button" @click="openWord(daily.word)">
                  查看详情 <Icon name="arrowRight" />
                </button>
              </div>
            </div>
          </template>
          <EmptyState
            v-else
            icon="book"
            title="今天的卡片还在路上"
            description="词典数据暂时不可用，稍后再来看看。"
          />
        </section>

        <section class="wordbook-card card">
          <div class="section-head">
            <h2>我的生词本</h2>
            <button class="section-link" type="button" @click="navigate('wordbook')">
              全部 <Icon name="chevronRight" />
            </button>
          </div>
          <div class="wb-progress-row">
            <div class="progress-ring" :style="{ '--progress': progress }">
              <div class="progress-ring-inner">
                <strong>{{ progress }}%</strong>
                <span>已掌握</span>
              </div>
            </div>
            <div class="wb-summary-text">
              <strong>{{ stats.total === 0 ? '还没有生词卡片' : `已收集 ${formatCount(stats.total)} 张卡片` }}</strong>
              <p>{{ stats.total === 0 ? '查词时点按星标，把想记住的词收进这里。' : `其中 ${formatCount(stats.learned)} 个已经标记为掌握。` }}</p>
            </div>
          </div>
          <div class="wb-stats">
            <div class="wb-stat"><strong>{{ formatCount(stats.learning || 0) }}</strong><span>学习中</span></div>
            <div class="wb-stat"><strong>{{ formatCount(stats.learned || 0) }}</strong><span>已掌握</span></div>
            <div class="wb-stat"><strong>{{ formatCount(stats.addedThisWeek || 0) }}</strong><span>本周新增</span></div>
          </div>
          <div class="wb-recent">
            <button
              v-for="item in recentWordbookWords"
              :key="item.word"
              class="mini-word"
              type="button"
              @click="openWord(item.word)"
            >
              {{ item.word }}
            </button>
            <span v-if="recentWordbookWords.length === 0" class="wb-empty">收藏的单词会出现在这里</span>
          </div>
          <button class="btn btn-ghost" type="button" @click="navigate('wordbook')">
            <Icon name="book" /> 打开生词本
          </button>
        </section>

        <section class="sources-section">
          <div class="section-head">
            <h2>词典来源</h2>
            <span class="source-status"><span class="source-dot"></span> 全部本地离线</span>
          </div>
          <div class="sources-grid" data-sources-grid>
            <SourceTile
              v-for="source in sources.sources"
              :key="source.id"
              :source="source"
              @open="openWord"
            />
          </div>
        </section>

        <section class="recent-card card">
          <div class="section-head">
            <h2>最近查询</h2>
            <button
              v-if="recent.length > 0"
              class="section-link"
              type="button"
              @click="clearHistory"
            >
              清空
            </button>
          </div>
          <div v-if="recent.length > 0" class="recent-list">
            <button
              v-for="(item, index) in recent"
              :key="`${item.word}-${index}`"
              class="recent-item"
              type="button"
              @click="openWord(item.word)"
            >
              <span class="recent-item-index">{{ index + 1 }}</span>
              <span class="recent-item-word">{{ item.word }}</span>
              <span class="recent-item-time">{{ relativeTime(item.at) }}</span>
            </button>
          </div>
          <div v-else class="recent-empty">
            <Icon name="clock" />
            <span>查过的单词会按时间出现在这里</span>
          </div>
          <button class="btn btn-ghost" type="button" @click="search.focusSearch()">
            <Icon name="search" /> 去查一个词
          </button>
        </section>

        <section class="tip-card card">
          <div class="tip-icon"><Icon name="lightbulb" /></div>
          <div class="tip-main">
            <strong>今日学习提示</strong>
            <p>{{ tip }}</p>
          </div>
          <span class="tip-label">TIP OF THE DAY</span>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import Icon from '../components/Icon.vue';
import AudioButton from '../components/AudioButton.vue';
import SourceTile from '../components/SourceTile.vue';
import EmptyState from '../components/EmptyState.vue';
import {
  TIPS,
  dayNumber,
  formatCount,
  formatToday,
  relativeTime,
  richText,
  uniquePosItems
} from '../lib/core.js';
import { collinsFirstExample, collinsShortDefinition } from '../lib/entry-html.js';
import { useHomeStore } from '../stores/home.js';
import { useWordbookStore } from '../stores/wordbook.js';
import { useSourcesStore } from '../stores/sources.js';
import { useSearchStore } from '../stores/search.js';
import { useToastStore } from '../stores/toast.js';
import { useModalStore } from '../stores/modal.js';
import { useOpenWord, useNavigate } from '../composables/useAppNavigation.js';
import { api } from '../api.js';

const homeStore = useHomeStore();
const wordbook = useWordbookStore();
const sources = useSourcesStore();
const search = useSearchStore();
const toast = useToastStore();
const modal = useModalStore();
const openWord = useOpenWord();
const navigate = useNavigate();

const daily = computed(() => (homeStore.home && homeStore.home.daily) || null);
const stats = computed(() => wordbook.stats);
const recent = computed(() => (homeStore.home && Array.isArray(homeStore.home.recent) ? homeStore.home.recent : []));
const recentWordbookWords = computed(() => wordbook.words.slice(0, 4));
const dailyPos = computed(() => uniquePosItems(daily.value && daily.value.pos, 3));
const shortDefinition = computed(() =>
  collinsShortDefinition(daily.value && daily.value.sources && daily.value.sources.collins && daily.value.sources.collins.data)
);
const dailyExample = computed(() =>
  collinsFirstExample(daily.value && daily.value.sources && daily.value.sources.collins && daily.value.sources.collins.data)
);
const dailyUk = computed(() => (daily.value && daily.value.phonetics && daily.value.phonetics.uk) || '');
const dailyUs = computed(() => (daily.value && daily.value.phonetics && daily.value.phonetics.us) || '');
const dailySaved = computed(() =>
  daily.value ? wordbook.isSaved(daily.value.word, daily.value.saved) : false
);
const progress = computed(() => {
  const total = Number(stats.value.total) || 0;
  const learned = Number(stats.value.learned) || 0;
  return total > 0 ? Math.round((learned / total) * 100) : 0;
});
const tip = computed(() => TIPS[dayNumber() % TIPS.length]);

function toggleDaily() {
  if (!daily.value) return;
  wordbook.toggle(daily.value.word, daily.value.gloss || '');
}

async function randomWord() {
  try {
    const word = await api.randomWord();
    if (word) openWord(word);
  } catch {
    toast.show('随机取词失败', { type: 'error' });
  }
}

async function clearHistory() {
  const ok = await modal.confirm('清空查询历史', '最近查询记录会从首页清除，但生词本不会受到影响。');
  if (!ok) return;
  try {
    await homeStore.clearHistory();
    toast.show('查询历史已清空');
  } catch {
    toast.show('清空历史失败', { type: 'error' });
  }
}

onMounted(() => {
  if (!homeStore.home && !homeStore.loading) homeStore.load();
});
</script>