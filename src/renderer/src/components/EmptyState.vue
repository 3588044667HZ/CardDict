<template>
  <div class="empty-state">
    <div class="empty-icon"><Icon :name="icon" /></div>
    <h3>{{ title }}</h3>
    <p v-if="description">{{ description }}</p>
    <div v-if="hint" class="empty-hint">{{ hint }}</div>
    <slot name="actions"></slot>
  </div>
</template>

<script setup>
import Icon from './Icon.vue';

defineProps({
  icon: { type: String, default: 'info' },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  hint: { type: String, default: '' }
});
</script>