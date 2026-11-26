import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useNavigationStore = defineStore('navigation', () => {
  const returnPage = ref('home');

  function setReturnPage(page) {
    if (['home', 'wordbook', 'settings'].includes(page)) returnPage.value = page;
  }

  function label() {
    if (returnPage.value === 'wordbook') return '返回生词本';
    if (returnPage.value === 'settings') return '返回设置';
    return '返回首页';
  }

  return { returnPage, setReturnPage, label };
});