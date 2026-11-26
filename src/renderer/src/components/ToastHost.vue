<template>
  <div class="toast-root" id="toast-root" aria-live="polite">
    <div
      v-for="item in toast.items"
      :key="item.id"
      class="toast"
      :class="{ 'is-error': item.type === 'error', 'is-out': item.leaving }"
      @mouseenter="toast.pause(item)"
      @mouseleave="toast.resume(item)"
    >
      <div class="toast-icon"><Icon :name="item.type === 'error' ? 'alert' : 'check'" /></div>
      <span>{{ item.message }}</span>
      <button
        v-if="item.actionLabel"
        class="toast-action"
        type="button"
        @click="toast.runAction(item)"
      >
        {{ item.actionLabel }}
      </button>
    </div>
  </div>
</template>

<script setup>
import Icon from './Icon.vue';
import { useToastStore } from '../stores/toast.js';

const toast = useToastStore();
</script>