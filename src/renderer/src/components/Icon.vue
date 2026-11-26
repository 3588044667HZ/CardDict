<template>
  <svg
    :class="className"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    v-html="paths"
  ></svg>
</template>

<script setup>
import { computed } from 'vue';
import { ICON_PATHS } from '../lib/core.js';

const props = defineProps({
  name: { type: String, required: true },
  className: { type: String, default: '' }
});

const paths = computed(() => ICON_PATHS[props.name] || '');
</script>