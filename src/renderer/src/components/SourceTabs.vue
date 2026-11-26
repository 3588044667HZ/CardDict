<template>
  <div class="tabs" role="tablist" aria-label="词典来源">
    <button
      v-for="tab in tabs"
      :key="tab.id"
      class="tab"
      :class="{ 'is-active': active === tab.id }"
      type="button"
      role="tab"
      :aria-selected="active === tab.id ? 'true' : 'false'"
      @click="$emit('select', tab.id)"
    >
      <span class="tab-dot" :class="{ 'is-empty': !tab.found }"></span>
      {{ tab.name }}
      <span class="tab-label-en">{{ tab.english }}</span>
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { SOURCE_UI } from '../lib/core.js';

const props = defineProps({
  sources: { type: Object, default: () => ({}) },
  active: { type: String, default: 'collins' }
});

defineEmits(['select']);

const tabs = computed(() =>
  Object.keys(SOURCE_UI).map((id) => ({
    id,
    name: SOURCE_UI[id].name,
    english: SOURCE_UI[id].english,
    found: Boolean(props.sources && props.sources[id] && props.sources[id].found)
  }))
);
</script>