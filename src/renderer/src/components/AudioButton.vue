<template>
  <button
    class="audio-chip"
    type="button"
    :title="title"
    :aria-label="title"
    @click.stop="speak"
  >
    <Icon name="volume" />
  </button>
</template>

<script setup>
import { computed } from 'vue';
import Icon from './Icon.vue';
import { playAudio } from '../composables/useTts.js';

const props = defineProps({
  word: { type: String, required: true },
  type: { type: [String, Number], default: 1 }
});

const title = computed(() => {
  const label = String(props.type) === '2' ? '美式' : '英式';
  return `播放${label}发音`;
});

function speak() {
  playAudio(props.word, props.type);
}
</script>