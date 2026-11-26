<template>
  <div>
    <div class="source-head">
      <div class="source-head-left">
        <div class="source-head-icon" :class="ui.className"><Icon :name="ui.icon" /></div>
        <div>
          <h3>{{ ui.name }}</h3>
          <p>{{ ui.description }}{{ countText }}</p>
        </div>
      </div>
      <span class="source-tag" :title="status.text">{{ tag }}</span>
    </div>

    <template v-if="!source.available">
      <EmptyState
        v-if="sourceId === 'oxford'"
        icon="globe"
        title="牛津词典数据尚未安装"
        description="将 oxford_advance.dat 与 newoxford.dat 放入词典目录（或提供 oxford.json 双解数据包）后，点击「刷新词典」即可加载；在此之前，其余词典仍可正常使用。"
        :hint="oxfordPath"
      >
        <template #actions>
          <button class="btn btn-primary" type="button" @click="refreshSources">
            <Icon name="refresh" />刷新词典
          </button>
          <button class="btn btn-ghost" type="button" @click="goSettings">
            <Icon name="info" />查看设置
          </button>
        </template>
      </EmptyState>
      <EmptyState
        v-else
        icon="database"
        :title="`${ui.name}数据文件缺失`"
        description="请确认词典数据文件完整，然后重新启动应用。"
        :hint="missingPath"
      >
        <template #actions>
          <button class="btn btn-ghost" type="button" @click="goSettings">
            <Icon name="info" />查看数据状态
          </button>
        </template>
      </EmptyState>
    </template>

    <template v-else-if="!source.found">
      <template v-if="sourceId === 'oxford' && source.error">
        <EmptyState
          icon="alert"
          title="词条读取失败"
          :description="source.error || '词典数据格式异常。'"
        >
          <template #actions>
            <button class="btn btn-ghost" type="button" @click="refreshSources">
              <Icon name="refresh" />刷新词典状态
            </button>
          </template>
        </EmptyState>
      </template>
      <template v-else>
        <div v-if="source.error" class="notice-banner">
          <Icon name="alert" /><span>{{ source.error }}</span>
        </div>
        <EmptyState
          v-if="sourceId === 'oxford' && source.loading"
          icon="globe"
          title="正在加载牛津数据"
          description="数据包正在读取，稍等片刻即可出现牛津释义。"
        >
          <template #actions>
            <div class="spinner"></div>
          </template>
        </EmptyState>
        <EmptyState
          v-else
          icon="book"
          :title="`${ui.name}暂未收录该词`"
          :description="`「${detail.word}」没有出现在${ui.name}词库中，试试切换上方其他词典标签页。`"
        />
      </template>
    </template>

    <template v-else>
      <EmptyState
        v-if="!hasData"
        icon="alert"
        title="词条读取失败"
        :description="source.error || '词典数据格式异常。'"
      >
        <template #actions>
          <button class="btn btn-ghost" type="button" @click="refreshSources">
            <Icon name="refresh" />刷新词典状态
          </button>
        </template>
      </EmptyState>
      <template v-else>
        <div v-if="source.error" class="notice-banner">
          <Icon name="alert" /><span>{{ source.error }}</span>
        </div>
        <div v-html="body" @click="onHtmlClick"></div>
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import Icon from './Icon.vue';
import EmptyState from './EmptyState.vue';
import { formatCount, SOURCE_UI, sourceStatusInfo } from '../lib/core.js';
import {
  renderChinese,
  renderCollins,
  renderOxfordSources,
  renderUnknown,
  renderWordNet
} from '../lib/entry-html.js';
import { useSettingsStore } from '../stores/settings.js';
import { useSourcesStore } from '../stores/sources.js';
import { useOpenWord, useNavigate } from '../composables/useAppNavigation.js';

const props = defineProps({
  detail: { type: Object, required: true },
  sourceId: { type: String, required: true }
});

const settings = useSettingsStore();
const sources = useSourcesStore();
const openWord = useOpenWord();
const navigate = useNavigate();

const ui = computed(() => SOURCE_UI[props.sourceId]);
const source = computed(
  () => props.detail.sources[props.sourceId] || { available: false, found: false }
);
const globalSource = computed(() => sources.byId(props.sourceId));
const status = computed(() => sourceStatusInfo({ ...source.value, id: props.sourceId }));
const countText = computed(() => {
  const global = globalSource.value;
  return global && global.count ? ` · ${formatCount(global.count)} 词` : '';
});
const tag = computed(() => {
  if (source.value.found) return '已收录';
  if (!source.value.available) return '未安装';
  if (source.value.loading) return '加载中';
  return '未收录';
});
const missingPath = computed(
  () => (globalSource.value && globalSource.value.path) || (settings.info && settings.info.dictDir) || ''
);
const oxfordPath = computed(
  () =>
    (settings.info && settings.info.dictDir) ||
    (sources.byId('oxford') && sources.byId('oxford').path) ||
    'resources/dicts'
);
const hasData = computed(() => {
  const value = source.value;
  return props.sourceId === 'oxford'
    ? Boolean(value.data || value.advance || value.newOxford)
    : Boolean(value.data);
});

const body = computed(() => {
  const value = source.value;
  const options = { showExamples: settings.showExamples };
  try {
    if (props.sourceId === 'collins') return renderCollins(value.data, options) || renderUnknown(value.data);
    if (props.sourceId === 'oxford') return renderOxfordSources(value, options) || renderUnknown(value);
    if (props.sourceId === 'enzh') return renderChinese(value.data) || renderUnknown(value.data);
    if (props.sourceId === 'wordnet') return renderWordNet(value.data) || renderUnknown(value.data);
  } catch {
    return renderUnknown(value.data);
  }
  return renderUnknown(value.data);
});

function onHtmlClick(event) {
  const target = event.target.closest('[data-action="search-word"]');
  if (!target) return;
  openWord(target.dataset.word);
}

function refreshSources() {
  sources.refreshNow();
}

function goSettings() {
  navigate('settings');
}
</script>