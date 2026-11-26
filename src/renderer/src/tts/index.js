import systemProvider from './providers/system.js';

const localModules = import.meta.glob('./local/*.js', { eager: true });
const providers = [systemProvider];

for (const module of Object.values(localModules)) {
  const provider = module && module.default;
  if (!provider || !provider.id || typeof provider.speak !== 'function') continue;
  if (providers.some((item) => item.id === provider.id)) continue;
  providers.push(provider);
}

export const DEFAULT_TTS_PROVIDER = 'system';

export function getTtsProviders() {
  return providers.map((provider) => ({
    id: provider.id,
    label: provider.label || provider.id,
    description: provider.description || ''
  }));
}

export function getTtsProvider(id) {
  return providers.find((provider) => provider.id === id) || null;
}
