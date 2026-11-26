<template>
  <div class="page settings-page">
    <div class="page-head">
      <div>
        <h1>设置</h1>
        <p>调整阅读偏好，管理本机数据与离线词典来源。</p>
      </div>
    </div>
    <div class="settings-grid">
      <section class="settings-card card">
        <h2>外观</h2>
        <p class="settings-sub">选择你喜欢的阅读方式，设置会自动保存在本机。</p>
        <div class="setting-row">
          <div class="setting-label"><strong>主题</strong><span>浅色、深色或跟随系统</span></div>
          <div class="theme-options">
            <button
              v-for="option in themeOptions"
              :key="option.id"
              class="theme-option"
              :class="{ 'is-active': settings.theme === option.id }"
              type="button"
              :aria-pressed="settings.theme === option.id ? 'true' : 'false'"
              @click="setTheme(option.id)"
            >
              <span class="theme-preview" :class="option.id"></span>
              {{ option.label }}
            </button>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-label"><strong>字号</strong><span>调整正文与释义的文字大小</span></div>
          <div class="font-options">
            <button
              v-for="option in fontOptions"
              :key="option.id"
              class="font-option"
              :class="{ 'is-active': settings.fontSize === option.id }"
              type="button"
              :aria-pressed="settings.fontSize === option.id ? 'true' : 'false'"
              @click="setSize(option.id)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-label">
            <strong>发音来源</strong>
            <span>选择发音按钮使用的语音来源；默认使用系统语音。</span>
          </div>
          <div class="font-options">
            <button
              v-for="provider in ttsProviders"
              :key="provider.id"
              class="font-option"
              :class="{ 'is-active': settings.ttsProvider === provider.id }"
              type="button"
              :title="provider.description"
              :aria-pressed="settings.ttsProvider === provider.id ? 'true' : 'false'"
              @click="settings.update({ ttsProvider: provider.id })"
            >
              {{ provider.label }}
            </button>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-label">
            <strong>搜索建议显示中文释义</strong>
            <span>在输入单词时，为自动补全的候选词显示简短中文翻译。</span>
          </div>
          <button
            class="switch"
            :class="{ 'is-on': settings.suggestionsZh }"
            type="button"
            role="switch"
            :aria-checked="settings.suggestionsZh ? 'true' : 'false'"
            aria-label="搜索建议显示中文释义"
            @click="toggleSetting('suggestionsZh')"
          >
            <span class="switch-thumb"></span>
          </button>
        </div>
        <div class="setting-row">
          <div class="setting-label">
            <strong>在柯林斯释义中显示例句</strong>
            <span>关闭后只显示释义，查词页面会更紧凑。</span>
          </div>
          <button
            class="switch"
            :class="{ 'is-on': settings.showExamples }"
            type="button"
            role="switch"
            :aria-checked="settings.showExamples ? 'true' : 'false'"
            aria-label="在柯林斯释义中显示例句"
            @click="toggleSetting('showExamples')"
          >
            <span class="switch-thumb"></span>
          </button>
        </div>
      </section>

      <section class="settings-card card">
        <h2>数据管理</h2>
        <p class="settings-sub">所有数据只保存在本机，不会上传到任何服务器。</p>
        <div class="setting-row">
          <div class="setting-label"><strong>查询历史</strong><span>最多保留 80 条最近查询，清空后无法恢复</span></div>
          <button class="btn btn-sm btn-ghost" type="button" @click="clearHistory">清空历史</button>
        </div>
        <div class="setting-row">
          <div class="setting-label">
            <strong>生词本备份</strong>
            <span>当前共 {{ formatCount(wordbook.stats.total || 0) }} 个单词，可导入或导出 JSON</span>
          </div>
          <div class="wb-toolbar-actions">
            <WordbookImportButton button-class="btn btn-sm btn-ghost" />
            <button class="btn btn-sm btn-soft" type="button" @click="wordbook.exportFile()">
              <Icon name="download" />导出
            </button>
          </div>
        </div>
        <div class="setting-row danger-row">
          <div class="setting-label">
            <strong>用户数据目录</strong>
            <span>设置、生词本和查询历史的位置</span>
          </div>
          <span class="user-data-path" :title="userData">{{ userData }}</span>
        </div>
      </section>

      <section class="settings-card lan-card card">
        <div class="source-head">
          <div class="source-head-left">
            <div class="source-head-icon enzh"><Icon name="globe" /></div>
            <div>
              <h3>局域网访问</h3>
              <p>手机、平板与电脑连接同一网络后，可通过以下地址使用卡片词典。</p>
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" type="button" @click="loadServerInfo">
            <Icon name="refresh" />刷新地址
          </button>
        </div>
        <div v-if="serverLoading" class="settings-sub">正在读取局域网地址…</div>
        <div v-else-if="serverError" class="notice-banner">
          <Icon name="alert" /><span>{{ serverError }}</span>
        </div>
        <template v-else>
          <div v-if="lanUrls.length > 0" class="lan-urls">
            <div v-for="url in lanUrls" :key="url" class="lan-url-row">
              <code class="lan-url">{{ url }}</code>
              <button class="btn btn-sm btn-soft" type="button" @click="copyUrl(url)">复制</button>
            </div>
          </div>
          <p v-else class="settings-sub">
            没有检测到可用的局域网地址，本机仍可通过 {{ localUrl || '当前地址' }} 访问。
          </p>
          <div class="notice-banner lan-warning">
            <Icon name="alert" />
            <span>局域网页面没有登录验证，同一网络中的设备都能访问词典、生词本和设置，请仅在可信网络中使用。</span>
          </div>
        </template>
      </section>

      <section class="settings-card sources-card card">
        <div class="source-head">
          <div class="source-head-left">
            <div class="source-head-icon collins"><Icon name="database" /></div>
            <div>
              <h3>离线词典来源</h3>
              <p>词典内容由本地数据文件提供，不联网也能查词</p>
            </div>
          </div>
          <button class="btn btn-sm btn-ghost" type="button" @click="sources.refreshNow()">
            <Icon name="refresh" />刷新词典
          </button>
        </div>
        <div class="source-list" data-source-list>
          <SourceRow v-for="source in sources.sources" :key="source.id" :source="source" />
        </div>
      </section>

      <section class="about-card card">
        <div class="about-logo" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none">
            <rect x="5" y="9" width="29" height="30" rx="6" fill="#ffffff" fill-opacity="0.28" transform="rotate(-8 5 9)"></rect>
            <rect x="12" y="7" width="29" height="32" rx="7" fill="#ffffff"></rect>
            <path d="M19 16h15M19 22h15M19 28h9" stroke="#F03744" stroke-width="2.4" stroke-linecap="round"></path>
          </svg>
        </div>
        <div class="about-main">
          <div class="about-title">
            <h2>卡片词典 CardDict</h2>
            <span>v{{ info.version || '1.0.0' }}</span>
          </div>
          <p>一款干净的离线英文词典：柯林斯、牛津、中文释义与 WordNet 卡片化呈现。无广告、无短视频信息流、无遥测。</p>
          <div class="about-actions">
            <button class="btn btn-sm btn-ghost" type="button" @click="modal.showLicense()">
              <Icon name="shield" />查看 MIT 许可证
            </button>
          </div>
          <div class="legal-note">
            <strong>开源与数据说明：</strong>本应用代码以 MIT 许可证开源。词典内容（包括 Collins、Oxford、英汉释义与 WordNet 数据）版权归各自权利人所有，<strong>不属于 MIT 授权范围</strong>，仅随应用用于个人离线查询与学习。请勿将词典数据用于商业分发。
          </div>
          <div class="about-meta">
            <span>Electron {{ info.electron || '' }}</span>
            <span>Chromium {{ info.chrome || '' }}</span>
            <span>Node {{ info.node || '' }}</span>
            <span>无广告 · 无短视频 · 无遥测</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import Icon from '../components/Icon.vue';
import SourceRow from '../components/SourceRow.vue';
import WordbookImportButton from '../components/WordbookImportButton.vue';
import { formatCount } from '../lib/core.js';
import { useSettingsStore } from '../stores/settings.js';
import { useWordbookStore } from '../stores/wordbook.js';
import { useSourcesStore } from '../stores/sources.js';
import { useHomeStore } from '../stores/home.js';
import { useModalStore } from '../stores/modal.js';
import { useToastStore } from '../stores/toast.js';
import { api } from '../api.js';
import { availableTtsProviders } from '../composables/useTts.js';

const settings = useSettingsStore();
const wordbook = useWordbookStore();
const sources = useSourcesStore();
const home = useHomeStore();
const modal = useModalStore();
const toast = useToastStore();

const themeOptions = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
  { id: 'system', label: '跟随系统' }
];
const fontOptions = [
  { id: 'small', label: '小' },
  { id: 'medium', label: '标准' },
  { id: 'large', label: '大' }
];
const ttsProviders = availableTtsProviders();

const info = computed(() => settings.info || {});
const userData = computed(
  () => info.value.userData || info.value.dataDir || '由 CardDict 本地服务管理'
);

const serverInfo = ref(null);
const serverLoading = ref(false);
const serverError = ref('');
const lanUrls = computed(() => {
  const urls = serverInfo.value && serverInfo.value.urls;
  return Array.isArray(urls) ? urls : [];
});
const localUrl = computed(() => (serverInfo.value && serverInfo.value.localUrl) || '');

async function loadServerInfo() {
  serverLoading.value = true;
  serverError.value = '';
  try {
    serverInfo.value = await api.serverInfo();
  } catch (error) {
    serverError.value = error && error.message ? error.message : '无法读取局域网地址';
  } finally {
    serverLoading.value = false;
  }
}

function fallbackCopy(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.width = '1px';
  textarea.style.height = '1px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {}
  textarea.remove();
  return copied;
}

async function copyUrl(url) {
  if (fallbackCopy(url)) {
    toast.show('已复制局域网地址');
    return;
  }
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(url);
      toast.show('已复制局域网地址');
      return;
    }
  } catch {}
  toast.show('复制失败，请手动选择地址', { type: 'error' });
}

onMounted(loadServerInfo);

function setTheme(id) {
  settings.update({ theme: id });
}

function setSize(id) {
  settings.update({ fontSize: id });
}

function toggleSetting(key) {
  if (!['suggestionsZh', 'showExamples'].includes(key)) return;
  settings.update({ [key]: !settings[key] });
}

async function clearHistory() {
  const ok = await modal.confirm('清空查询历史', '最近查询记录会从首页清除，但生词本不会受到影响。');
  if (!ok) return;
  try {
    await home.clearHistory();
    toast.show('查询历史已清空');
  } catch {
    toast.show('清空历史失败', { type: 'error' });
  }
}
</script>