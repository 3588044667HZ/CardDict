<template>
  <header class="word-header card">
    <div class="word-header-main">
      <div class="word-main">
        <div class="word-title-row">
          <h1 class="word-title">{{ detail.word }}</h1>
          <div class="word-pos">
            <span v-for="item in posChips" :key="item.label" class="pos-chip" :title="item.raw">
              {{ item.label }}
            </span>
          </div>
        </div>
        <div class="phonetic-rows">
          <span class="phonetic-row">
            <span class="phonetic-label">英</span>
            <span v-if="uk" class="phonetic-text">{{ uk }}</span>
            <span v-else class="phonetic-empty">暂无音标</span>
            <AudioButton :word="detail.word" :type="1" />
          </span>
          <span class="phonetic-row">
            <span class="phonetic-label">美</span>
            <span v-if="us" class="phonetic-text">{{ us }}</span>
            <span v-else class="phonetic-empty">暂无音标</span>
            <AudioButton :word="detail.word" :type="2" />
          </span>
        </div>
        <div class="word-meta-row">
          <button
            v-for="form in wordForms"
            :key="`form-${form}`"
            class="form-chip"
            type="button"
            @click="$emit('open-word', form)"
          >
            <span class="form-label">词形</span>{{ form }}
          </button>
          <button
            v-for="form in seeAlso"
            :key="`see-${form}`"
            class="form-chip"
            type="button"
            @click="$emit('open-word', form)"
          >
            <span class="form-label">参见</span>{{ form }}
          </button>
          <template v-if="starValue >= 1 && starValue <= 5">
            <span class="form-label">柯林斯星级</span>
            <span class="source-tag">{{ stars }}</span>
          </template>
          <span v-if="sourceCount > 0" class="form-label">收录于 {{ sourceCount }} 部词典</span>
        </div>
      </div>
      <div v-if="detail.found" class="word-actions">
        <button
          class="star-btn"
          :class="{ 'is-saved': saved }"
          type="button"
          :aria-pressed="saved ? 'true' : 'false'"
          @click="$emit('toggle-saved')"
        >
          <Icon name="star" />
          <span>{{ saved ? '已收藏' : '收藏' }}</span>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue';
import Icon from './Icon.vue';
import AudioButton from './AudioButton.vue';
import { uniquePosItems } from '../lib/core.js';

const props = defineProps({
  detail: { type: Object, required: true },
  saved: { type: Boolean, default: false }
});

defineEmits(['toggle-saved', 'open-word']);

const posChips = computed(() => uniquePosItems(props.detail.pos, 6));
const wordForms = computed(() => (props.detail.wordForms || []).slice(0, 10));
const seeAlso = computed(() => (props.detail.seeAlso || []).slice(0, 8));
const uk = computed(() => (props.detail.phonetics && props.detail.phonetics.uk) || '');
const us = computed(() => (props.detail.phonetics && props.detail.phonetics.us) || '');
const sourceCount = computed(() =>
  props.detail.foundSources ? props.detail.foundSources.length : 0
);
const starValue = computed(() =>
  props.detail.stars && props.detail.stars.length ? Number(props.detail.stars[0]) : 0
);
const stars = computed(() => '★'.repeat(Math.round(starValue.value)));
</script>