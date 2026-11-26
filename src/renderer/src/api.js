async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && data.error
        ? data.error
        : `请求失败（${response.status}）`;
    throw new Error(message);
  }
  return data;
}

function jsonBody(value) {
  return { body: JSON.stringify(value) };
}

export const api = {
  info: () => request('/api/app-info'),
  serverInfo: () => request('/api/server-info'),
  suggest: (query) => request(`/api/suggest?q=${encodeURIComponent(query)}`),
  searchWord: (word) => request(`/api/word/${encodeURIComponent(word)}`),
  homeData: () => request('/api/home'),
  randomWord: () => request('/api/random-word'),
  wordbook: {
    list: () => request('/api/wordbook'),
    add: (word, gloss) =>
      request('/api/wordbook', { method: 'POST', ...jsonBody({ word, gloss }) }),
    remove: (word) =>
      request(`/api/wordbook/${encodeURIComponent(word)}`, { method: 'DELETE' }),
    restore: (item) =>
      request('/api/wordbook/restore', { method: 'POST', ...jsonBody(item) }),
    setLearned: (word, learned) =>
      request(`/api/wordbook/${encodeURIComponent(word)}/learned`, {
        method: 'POST',
        ...jsonBody({ learned })
      }),
    importWords: (words) =>
      request('/api/wordbook/import', { method: 'POST', ...jsonBody({ words }) }),
    exportFile: async () => {
      const anchor = document.createElement('a');
      anchor.href = '/api/wordbook/export';
      anchor.download = '';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return { saved: true };
    }
  },
  history: {
    list: () => request('/api/history'),
    clear: () => request('/api/history', { method: 'DELETE' })
  },
  settings: {
    get: () => request('/api/settings'),
    update: (patch) =>
      request('/api/settings', { method: 'PATCH', ...jsonBody(patch) })
  },
  sources: {
    status: () => request('/api/sources'),
    refresh: () => request('/api/sources/refresh', { method: 'POST' })
  },
  license: () => request('/api/license')
};