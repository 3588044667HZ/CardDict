import { useRouter } from 'vue-router';
import { useSearchStore } from '../stores/search.js';
import { useWordStore } from '../stores/word.js';

export function useOpenWord() {
  const router = useRouter();
  const search = useSearchStore();
  const word = useWordStore();

  return (rawWord) => {
    const clean = String(rawWord === undefined || rawWord === null ? '' : rawWord).trim();
    if (!clean) {
      search.focusSearch();
      return;
    }
    search.query = clean;
    const current = router.currentRoute.value;
    if (current.name === 'word' && String(current.params.word || '') === clean) {
      const view = document.getElementById('view');
      if (view) view.scrollTop = 0;
      word.lookup(clean);
      return;
    }
    router.push({ name: 'word', params: { word: clean } }).catch(() => {});
  };
}

export function useNavigate() {
  const router = useRouter();
  return (page) => {
    const name = ['home', 'wordbook', 'settings'].includes(page) ? page : 'home';
    router.push({ name }).catch(() => {});
  };
}