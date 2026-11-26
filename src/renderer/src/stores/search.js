import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useSearchStore = defineStore('search', () => {
  const query = ref('');
  const focusRequest = ref(0);

  function focusSearch() {
    focusRequest.value += 1;
  }

  return { query, focusRequest, focusSearch };
});