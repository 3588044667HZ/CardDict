<template>
  <div class="source-tile">
    <div class="source-tile-top">
      <div class="source-badge" :class="ui.className">{{ badgeText }}</div>
      <div class="source-name">
        <strong>{{ ui.name }}</strong>
        <span>{{ ui.english || '' }}</span>
      </div>
      <span class="source-status" :class="status.className">
        <span class="source-dot"></span>{{ status.text }}
      </span>
    </div>
    <div class="source-tile-foot">
      <span class="source-count"><strong>{{ status.countText }}</strong></span>
      <button
        v-if="source.available"
        class="source-example"
        type="button"
        @click="$emit('open', exampleWord)"
      >
        查看示例
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { SOURCE_UI, sourceStatusInfo } from '../lib/core.js';

const props = defineProps({
  source: { type: Object, required: true }
});

defineEmits(['open']);

const ui = computed(
  () =>
    SOURCE_UI[props.source.id] || {
      name: props.source.name || props.source.id,
      english: props.source.nameEn || '',
      className: 'collins',
      example: 'hello'
    }
);

const status = computed(() => sourceStatusInfo(props.source));

const badgeText = computed(() =>
  props.source.id === 'enzh' ? '中' : (ui.value.english || ui.value.name || '?').charAt(0).toUpperCase()
);

const exampleWord = computed(() => ui.value.example || 'hello');
</script>