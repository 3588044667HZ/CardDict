<template>
  <div class="source-row">
    <div class="source-badge" :class="ui.className">{{ badgeText }}</div>
    <div class="source-row-info">
      <div class="source-row-title">
        <strong>{{ ui.name }}</strong>
        <span>{{ ui.english || '' }}</span>
      </div>
      <div class="source-row-detail" :title="source.fileName || ''">{{ layerDetail }}</div>
    </div>
    <div class="source-row-right">
      <div class="source-row-count">{{ status.countText }}</div>
      <div class="source-row-status" :class="statusClass">{{ status.text }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { SOURCE_UI, formatCount, sourceStatusInfo } from '../lib/core.js';

const props = defineProps({
  source: { type: Object, required: true }
});

const ui = computed(
  () =>
    SOURCE_UI[props.source.id] || {
      name: props.source.name || props.source.id,
      english: props.source.nameEn || '',
      className: 'collins'
    }
);

const status = computed(() => sourceStatusInfo(props.source));

const badgeText = computed(() =>
  props.source.id === 'enzh' ? '中' : (ui.value.english || ui.value.name || '?').charAt(0).toUpperCase()
);

const layerDetail = computed(() =>
  Array.isArray(props.source.layers) && props.source.layers.length > 0
    ? props.source.layers
        .map(
          (layer) =>
            `${layer.label} ${layer.available ? `${formatCount(layer.count || 0)} 词` : '缺失'}`
        )
        .join(' · ')
    : props.source.fileName || ''
);

const statusClass = computed(() => {
  if (status.value.className === 'is-missing') return 'missing';
  if (status.value.className === 'is-loading') return 'loading';
  return '';
});
</script>