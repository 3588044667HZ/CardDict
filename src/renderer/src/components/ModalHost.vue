<template>
  <div class="modal-root" id="modal-root" :class="{ 'is-open': !!modal.current }" ref="rootEl">
    <template v-if="modal.current">
      <div class="modal-backdrop" @click="onBackdrop"></div>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head">
          <h2 id="modal-title">{{ modal.current.title }}</h2>
          <p v-if="modal.current.description">{{ modal.current.description }}</p>
        </div>
        <div
          v-if="modal.current.body"
          class="modal-body"
          :class="modal.current.bodyClass"
          v-html="modal.current.body"
        ></div>
        <div class="modal-foot">
          <button
            v-for="(action, index) in modal.current.actions"
            :key="index"
            class="btn"
            :class="buttonClass(action)"
            type="button"
            :data-autofocus="action.autofocus ? 'true' : undefined"
            @click="modal.finish(action.value)"
          >
            {{ action.label }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue';
import { useModalStore } from '../stores/modal.js';

const modal = useModalStore();
const rootEl = ref(null);

function buttonClass(action) {
  if (action.kind === 'ghost') return 'btn-ghost';
  if (action.kind === 'danger') return 'btn-danger';
  return 'btn-primary';
}

function onBackdrop() {
  if (!modal.current) return;
  modal.finish(modal.current.cancelValue === undefined ? false : modal.current.cancelValue);
}

watch(
  () => modal.current,
  async (value) => {
    if (!value) return;
    await nextTick();
    const target = rootEl.value && rootEl.value.querySelector('[data-autofocus]');
    if (target) setTimeout(() => target.focus(), 30);
  }
);
</script>