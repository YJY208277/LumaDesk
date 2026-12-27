import { store } from './store.js';
import { sound } from './sound.js';
import { timer } from './timer.js';
import { icon } from './icons.js';
import {
  $, $$, dateKey, escapeHTML, formatDateCN, greetingForHour, relativeTime, stripHTML, weekdayCN, weekdayShort, pad
} from './utils.js';
import { showToast, openModal, confirmDialog } from './ui.js';
import { ACCENTS, WALLPAPERS } from './seed.js';

import dashboardPage from './pages/dashboard.js';
import focusPage from './pages/focus.js';
import tasksPage from './pages/tasks.js';
import checkinPage from './pages/checkin.js';
import notesPage from './pages/notes.js';
import mindmapPage from './pages/mindmap.js';
import flowchartPage from './pages/flowchart.js';
import flashcardsPage from './pages/flashcards.js';
import countdownPage from './pages/countdown.js';
import habitsPage from './pages/habits.js';
import pluginsPage from './pages/plugins.js';
import settingsPage from './pages/settings.js';

const ROUTES = [
  { id: 'dashboard', label: '工作台首页', note: '把今天的专注与知识放在一处', icon: 'dashboard', group: 'daily', page: dashboardPage },
  { id: 'focus', label: '专注空间', note: '整窗沉浸，给自己一段不被打扰的时间', icon: 'focus', group: 'daily', page: focusPage, moduleKey: 'focus' },
  { id: 'tasks', label: '待办与完成度', note: '今天最重要的一步，从这里开始', icon: 'tasks', group: 'daily', page: tasksPage, moduleKey: 'tasks' },
  { id: 'checkin', label: '签到打卡', note: '记录今天的状态，看见坚持的形状', icon: 'checkin', group: 'daily', page: checkinPage, moduleKey: 'checkin' },
  { id: 'notes', label: '知识笔记', note: '把读过的、想过的，认真留下来', icon: 'notes', group: 'create', page: notesPage, moduleKey: 'notes' },
  { id: 'mindmap', label: '思维导图', note: '把零散的想法连成一张地图', icon: 'mindmap', group: 'create', page: mindmapPage, moduleKey: 'mindmap' },
  { id: 'flowchart', label: '流程图', note: '把流程、结构与因果关系画清楚', icon: 'flowchart', group: 'create', page: flowchartPage, moduleKey: 'flowchart' },
  { id: 'flashcards', label: '闪卡复习', note: '间隔重复，让知识慢慢长在脑子里', icon: 'flashcards', group: 'plan', page: flashcardsPage, moduleKey: 'flashcards' },
  { id: 'countdown', label: '倒数日', note: '重要的日子，值得被温柔地记住', icon: 'countdown', group: 'plan', page: countdownPage, moduleKey: 'countdown' },
  { id: 'habits', label: '习惯与喝水', note: '照顾身体，也是一件重要的小事', icon: 'habits', group: 'plan', page: habitsPage, moduleKey: 'habits' },
  { id: 'plugins', label: '插件中心', note: '留下需要的，隐藏不需要的', icon: 'plugins', group: 'system', page: pluginsPage },
  { id: 'settings', label: '设置与备份', note: '让这间书房更合你的心意', icon: 'settings', group: 'system', page: settingsPage }
];

const GROUPS = [
  { id: 'daily', label: '日常' },
  { id: 'create', label: '知识创作' },
  { id: 'plan', label: '计划与习惯' },
  { id: 'system', label: '系统' }
];

const MODULES = [
  { key: 'focus', name: '专注空间', desc: '沉浸场景计时、白噪音与专注记录', icon: 'focus' },
  { key: 'tasks', name: '待办与完成度', desc: '任务清单、子步骤与优先级', icon: 'tasks' },
  { key: 'checkin', name: '签到打卡', desc: '每日心情、连续天数与热力图', icon: 'checkin' },
  { key: 'notes', name: '知识笔记', desc: '分文件夹的富文本笔记', icon: 'notes' },
  { key: 'mindmap', name: '思维导图', desc: '可编辑的放射状知识结构', icon: 'mindmap' },
  { key: 'flowchart', name: '流程图', desc: '节点、连线与流程编排', icon: 'flowchart' },
  { key: 'flashcards', name: '闪卡复习', desc: '记忆卡片与间隔重复', icon: 'flashcards' },
  { key: 'countdown', name: '倒数日', desc: '重要日期与剩余天数', icon: 'countdown' },
  { key: 'habits', name: '习惯与喝水', desc: '喝水记录与习惯热力格', icon: 'habits' }
];

const ROUTE_MAP = new Map(ROUTES.map((route) => [route.id, route]));

let shell = null;
let pageRoot = null;
let activeCleanup = null;
let currentRouteId = null;
let paletteLayer = null;
let palettePreviousFocus = null;
let clockTimer = null;
let soundPlayerOpen = false;

function platformConfig() {
  const platform = window.lumaDesktop?.platform || navigator.platform || '';
  return { isMac: /Mac|iPhone|iPad/.test(platform), isDesktop: Boolean(window.lumaDesktop?.isDesktop) };
}

function hexToRgb(hex) {
  const value = String(hex || '').replace('#', '');
  const normalized = value.length === 3 ? value.split('').map((char) => char + char).join('') : value;
  const number = parseInt(normalized, 16);
  if (!Number.isFinite(number)) return '63, 102, 84';
  const r = (number >> 16) & 255;
  const g = (number >> 8) & 255;
  const b = number & 255;
  return `${r}, ${g}, ${b}`;
}

function getRouteIdFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTE_MAP.has(raw) ? raw : 'dashboard';
}

function navigate(routeId) {
  const target = ROUTE_MAP.has(routeId) ? routeId : 'dashboard';
  if (getRouteIdFromHash() === target && window.location.hash.replace(/^#\/?/, '') === target) {
    renderRoute();
    return;
  }
  window.location.hash = `#/${target}`;
}

function logoMarkup() {
  return `<div class="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 64 64">
      <rect x="2" y="2" width="60" height="60" rx="18" fill="#27473a"/>
      <circle cx="43" cy="21" r="9" fill="#f0dbab"/>
      <path d="M2 46 L19 29 L31 41 L44 25 L62 45 V62 H2Z" fill="#7f9f87"/>
      <path d="M2 54 L22 45 L39 55 L49 48 L62 55 V62 H2Z" fill="#eef0dd" opacity=".9"/>
    </svg>
  </div>`;
}

function navBadge(routeId) {
  const state = store.state;
  if (routeId === 'tasks') {
    const count = state.tasks.filter((task) => !task.done).length;
    return count ? { text: String(count), hot: false } : null;
  }
  if (routeId === 'flashcards') {
    const todayKey = dateKey();
    const count = state.decks.reduce((total, deck) => total + deck.cards.filter((card) => !card.nextDue || card.nextDue <= todayKey).length, 0);
    return count ? { text: String(count), hot: false } : null;
  }
  if (routeId === 'checkin' && !state.checkins[todayKeySafe()]) {
    return { text: '未签', hot: true };
  }
  return null;
}

function todayKeySafe() {
  try { return dateKey(); } catch { return ''; }
}

function navMarkup() {
  const settings = store.state.settings;
  const hidden = new Set(settings.hiddenModules || []);
  return GROUPS.map((group) => {
    const items = ROUTES.filter((route) => route.group === group.id);
    if (!items.length) return '';
    return `<div class="nav-group" data-group="${group.id}">
      <div class="nav-group-label">${group.label}</div>
      ${items.map((route) => {
        const isHidden = route.moduleKey && hidden.has(route.moduleKey);
        return `<a class="nav-item ${route.id === currentRouteId ? 'is-active' : ''}" href="#/${route.id}" data-nav-route="${route.id}" title="${escapeHTML(route.label)}"${isHidden ? ' hidden' : ''}>
          ${icon(route.icon, '', 17)}
          <span class="nav-label">${escapeHTML(route.label)}</span>
          <span class="nav-slot"></span>
        </a>`;
      }).join('')}
    </div>`;
  }).join('');
}

function renderShell() {
  const state = store.state;
  const { isDesktop } = platformConfig();
  const shortcutLabel = platformConfig().isMac ? '⌘ K' : 'Ctrl K';
  document.getElementById('app').innerHTML = `
    <div class="app-shell" id="app-shell" data-page="dashboard">
      <header class="titlebar">
        <div class="titlebar-brand">
          ${logoMarkup()}
          <div class="brand-copy">
            <span class="brand-name">LumaDesk</span>
            <span class="brand-cn">栖光学习台</span>
          </div>
        </div>
        <div class="titlebar-center">
          <span class="titlebar-page" id="titlebar-page">工作台首页</span>
          <span class="titlebar-crumb">·</span>
          <span class="titlebar-note" id="titlebar-note"></span>
        </div>
        <div class="titlebar-actions">
          <button type="button" class="titlebar-icon-btn" id="quick-focus" title="前往专注空间" aria-label="前往专注空间">${icon('focus', '', 15)}</button>
          <button type="button" class="titlebar-search" id="titlebar-search" aria-label="打开全局搜索">
            ${icon('search', '', 14)}
            <span>全局搜索</span>
            <span class="kbd">${shortcutLabel}</span>
          </button>
          <div class="titlebar-clock" title="本地时间">${icon('clock', '', 14)}<span id="titlebar-clock"></span></div>
          <div class="window-controls">
            <button type="button" class="window-btn" data-window="minimize" aria-label="最小化">${icon('minimize', '', 13)}</button>
            <button type="button" class="window-btn" data-window="maximize" id="window-maximize" aria-label="最大化">${icon('square', '', 12)}</button>
            <button type="button" class="window-btn close" data-window="close" aria-label="关闭">${icon('x', '', 13)}</button>
          </div>
        </div>
      </header>
      <aside class="sidebar" id="sidebar" aria-label="主导航">
        <button type="button" class="sidebar-collapse-btn" id="sidebar-collapse" aria-label="收起或展开侧边栏" title="收起或展开侧边栏">${icon('panel', '', 14)}</button>
        <div class="sidebar-scroll">
          <button type="button" class="sidebar-profile" id="sidebar-profile" title="个人设置">
            <span class="avatar" id="sidebar-avatar">${escapeHTML(state.profile.monogram || state.profile.name?.slice(0, 1) || '光')}</span>
            <span class="profile-copy">
              <span class="profile-name" id="sidebar-name">${escapeHTML(state.profile.name || '学习者')}</span>
              <span class="profile-sub" id="sidebar-tagline">${escapeHTML(state.profile.tagline || '本地学习者')}</span>
            </span>
            <span class="profile-dot">${icon('chevronRight', '', 14)}</span>
          </button>
          <nav class="sidebar-nav" id="sidebar-nav">${navMarkup()}</nav>
        </div>
        <div class="sidebar-foot">
          <div class="local-status" title="无需登录，所有内容只保存在这台设备">
            ${icon('save', '', 16)}
            <div class="local-status-copy">
              <div class="local-status-title" id="local-status-title">${isDesktop ? '本地自动保存' : '浏览器本地存储'}</div>
              <div class="local-status-sub" id="local-status-sub">刚刚保存</div>
            </div>
          </div>
        </div>
      </aside>
      <main class="main-area" id="main-area">
        <div class="page-root" id="page-root"></div>
      </main>
      <div class="toast-stack" id="toast-stack" aria-live="polite"></div>
    </div>
  `;
  shell = document.getElementById('app-shell');
  pageRoot = document.getElementById('page-root');
  document.body.classList.toggle('is-desktop', isDesktop);

  shell.addEventListener('click', (event) => {
    const windowButton = event.target.closest('[data-window]');
    if (windowButton) {
      const action = windowButton.dataset.window;
      if (action === 'minimize') window.lumaDesktop?.minimize?.();
      if (action === 'maximize') window.lumaDesktop?.toggleMaximize?.();
      if (action === 'close') window.lumaDesktop?.close?.();
      return;
    }
    if (event.target.closest('#sidebar-collapse')) {
      toggleSidebar();
      return;
    }
    if (event.target.closest('#sidebar-profile')) {
      navigate('settings');
      return;
    }
    if (event.target.closest('#quick-focus')) {
      navigate('focus');
      return;
    }
    if (event.target.closest('#titlebar-search')) {
      openPalette();
      return;
    }
  });

  window.lumaDesktop?.onMaximized?.((maximized) => {
    const button = document.getElementById('window-maximize');
    if (button) {
      button.title = maximized ? '还原' : '最大化';
      button.setAttribute('aria-label', maximized ? '还原' : '最大化');
      button.innerHTML = icon(maximized ? 'copy' : 'square', '', 12);
    }
  });

  const clock = document.getElementById('titlebar-clock');
  const updateClock = () => {
    const now = new Date();
    if (clock) clock.textContent = `${now.getMonth() + 1}月${now.getDate()}日 ${weekdayCN(now).replace('星期', '周')} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  };
  updateClock();
  if (clockTimer) clearInterval(clockTimer);
  clockTimer = setInterval(updateClock, 20000);
}

function toggleSidebar() {
  store.state.settings.sidebarCollapsed = !store.state.settings.sidebarCollapsed;
  store.save();
}

function applyAppearance() {
  const settings = store.state.settings;
  const accent = ACCENTS.find((item) => item.id === settings.accent) || ACCENTS[0];
  const root = document.documentElement;
  root.dataset.accent = accent.id;
  root.style.setProperty('--accent', accent.accent);
  root.style.setProperty('--accent-rgb', hexToRgb(accent.accent));
  root.style.setProperty('--accent-strong', accent.deep);
  root.style.setProperty('--accent-soft', accent.soft);
  document.body.dataset.accent = accent.id;
  root.dataset.wallpaper = settings.wallpaper;

  // Extension toggles live on <html> so they can affect shell-level surfaces.
  const extensions = settings.extensions || {};
  root.classList.toggle('ext-paper', extensions.paperGrain !== false);
  root.classList.toggle('ext-no-focus-music', extensions.focusMusic === false);

  const wallpaper = WALLPAPERS.find((item) => item.id === settings.wallpaper) || WALLPAPERS[0];
  if (shell) {
    // CSS url() tokens inside custom properties resolve against the stylesheet
    // that consumes them, not against the document. Resolve to an absolute URL
    // first so this works from both the preview server and the luma:// scheme.
    const focusImage = new URL(wallpaper.src, document.baseURI).href;
    shell.style.setProperty('--focus-image', `url("${focusImage}")`);
    shell.classList.toggle('sidebar-collapsed', Boolean(settings.sidebarCollapsed));
    const toggle = document.getElementById('sidebar-collapse');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(Boolean(settings.sidebarCollapsed)));
      toggle.style.transform = settings.sidebarCollapsed ? 'rotate(180deg)' : '';
    }
  }
}

function updateShellChrome() {
  if (!shell || !store.state) return;
  const state = store.state;
  const settings = state.settings;
  const hidden = new Set(settings.hiddenModules || []);
  $$('.nav-item', shell).forEach((item) => {
    const id = item.dataset.navRoute;
    const route = ROUTE_MAP.get(id);
    const isHidden = route?.moduleKey && hidden.has(route.moduleKey);
    item.hidden = Boolean(isHidden);
    item.classList.toggle('is-active', id === currentRouteId);
    const slot = item.querySelector('.nav-slot');
    if (slot) {
      const badge = navBadge(id);
      slot.innerHTML = badge ? `<span class="nav-badge${badge.hot ? ' hot' : ''}">${escapeHTML(badge.text)}</span>` : '';
    }
  });
  $$('.nav-group', shell).forEach((group) => {
    const items = $$('.nav-item:not([hidden])', group);
    group.hidden = items.length === 0;
  });
  const avatar = document.getElementById('sidebar-avatar');
  const name = document.getElementById('sidebar-name');
  const tagline = document.getElementById('sidebar-tagline');
  if (avatar) avatar.textContent = state.profile.monogram || state.profile.name?.slice(0, 1) || '光';
  if (name) name.textContent = state.profile.name || '学习者';
  if (tagline) tagline.textContent = state.profile.tagline || '本地学习者';
  const sub = document.getElementById('local-status-sub');
  if (sub) {
    const time = new Date(store.lastSavedAt || Date.now());
    const label = store.isDesktop ? '本地自动保存' : '浏览器本地存储';
    const title = document.getElementById('local-status-title');
    if (title) title.textContent = label;
    sub.textContent = `${store.isDesktop ? '已保存' : '已写入'} ${pad(time.getHours())}:${pad(time.getMinutes())}`;
  }
  applyAppearance();
}

function renderRoute() {
  if (!store.state) return;
  let routeId = getRouteIdFromHash();
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (raw && !ROUTE_MAP.has(raw)) {
    history.replaceState(null, '', '#/dashboard');
    routeId = 'dashboard';
  }
  const route = ROUTE_MAP.get(routeId);
  currentRouteId = routeId;
  if (typeof activeCleanup === 'function') {
    try { activeCleanup(); } catch (error) { console.warn('[LumaDesk] page cleanup failed:', error); }
  }
  activeCleanup = null;
  if (!shell) renderShell();

  document.documentElement.dataset.page = routeId;
  shell.dataset.page = routeId;
  const titlePage = document.getElementById('titlebar-page');
  const titleNote = document.getElementById('titlebar-note');
  if (titlePage) titlePage.textContent = route.label;
  if (titleNote) titleNote.textContent = route.note;
  document.title = `${route.label} · LumaDesk`;
  // Swap out the page root on every render. Page modules attach their click
  // handlers to the root they are mounted with; reusing one persistent node
  // would keep old handlers alive and fire actions multiple times on revisit.
  const freshPageRoot = document.createElement('div');
  freshPageRoot.id = 'page-root';
  freshPageRoot.className = 'page-root';
  pageRoot.replaceWith(freshPageRoot);
  pageRoot = freshPageRoot;
  pageRoot.classList.toggle('no-pad', Boolean(route.page?.fullBleed));
  pageRoot.innerHTML = '';

  try {
    if (typeof route.page.render !== 'function') throw new Error('页面模块缺少 render 方法');
    const html = route.page.render(appContext);
    pageRoot.innerHTML = html;
    if (typeof route.page.mount === 'function') {
      activeCleanup = route.page.mount(pageRoot, appContext) || null;
    }
    updateShellChrome();
  } catch (error) {
    console.error('[LumaDesk] 页面渲染失败:', error);
    pageRoot.innerHTML = `<div class="page"><div class="card card-pad render-error">
      <div class="eyebrow">Page error</div>
      <h2 class="section-title" style="margin-top:8px">这页暂时没能打开</h2>
      <p class="muted" style="margin:10px 0 16px">${escapeHTML(error?.message || String(error))}</p>
      <button type="button" class="btn primary" id="retry-route">${icon('refresh', '', 15)} 重新载入</button>
    </div></div>`;
    pageRoot.querySelector('#retry-route')?.addEventListener('click', () => renderRoute());
  }
  updateShellChrome();
}

function closePalette() {
  if (!paletteLayer) return;
  const layer = paletteLayer;
  paletteLayer = null;
  layer.remove();
  document.removeEventListener('keydown', onPaletteGlobalKey);
  if (palettePreviousFocus && typeof palettePreviousFocus.focus === 'function' && palettePreviousFocus.isConnected) {
    palettePreviousFocus.focus();
  }
  palettePreviousFocus = null;
}

function onPaletteGlobalKey(event) {
  if (event.key !== 'k' && event.key !== 'K') return;
  if (!(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  if (paletteLayer) closePalette();
  else openPalette();
}

function paletteItems(query) {
  const state = store.state;
  const hidden = new Set(state.settings.hiddenModules || []);
  const q = query.trim().toLowerCase();
  const matches = (...values) => {
    if (!q) return true;
    return values.some((value) => String(value || '').toLowerCase().includes(q));
  };
  const results = [];

  ROUTES.forEach((route) => {
    if (route.moduleKey && hidden.has(route.moduleKey)) return;
    if (matches(route.label, route.note, route.id)) {
      results.push({
        category: '页面',
        icon: route.icon,
        title: route.label,
        sub: route.note,
        action: () => {
          closePalette();
          navigate(route.id);
        }
      });
    }
  });

  const quickActions = [
    { title: state.settings.sidebarCollapsed ? '展开侧边栏' : '收起侧边栏', sub: '切换导航栏显示', iconName: 'panel', run: toggleSidebar },
    { title: sound.playing ? '暂停专注音乐' : '播放专注音乐', sub: '本地生成的环境声与旋律', iconName: 'music', run: async () => { try { await sound.toggle(); showToast(sound.playing ? '专注音乐已开始' : '专注音乐已暂停'); } catch (error) { showToast(error?.message || '当前环境暂时无法播放音频', { type: 'error' }); } } },
    { title: '开始一段专注', sub: '前往沉浸专注空间', iconName: 'focus', run: () => navigate('focus') },
    { title: '去签到', sub: '记录今天的心情与状态', iconName: 'checkin', run: () => navigate('checkin') }
  ];
  if (!q || matches('快捷操作', '专注音乐', '侧边栏', '签到', '开始专注')) {
    quickActions.filter((action) => !q || matches(action.title, action.sub)).forEach((action) => {
      results.push({
        category: '快捷操作',
        icon: action.iconName,
        title: action.title,
        sub: action.sub,
        action: () => {
          closePalette();
          Promise.resolve(action.run()).catch((error) => showToast(error?.message || '操作失败', { type: 'error' }));
        }
      });
    });
  }

  state.notes.forEach((note) => {
    if (!matches(note.title, note.folder, note.tags.join(' '))) return;
    results.push({
      category: '笔记',
      icon: 'notes',
      title: note.title,
      sub: `${note.folder}${note.tags.length ? ` · ${note.tags.join(' / ')}` : ''}`,
      action: () => {
        state.ui.openNoteId = note.id;
        store.save();
        closePalette();
        navigate('notes');
      }
    });
  });

  state.tasks.forEach((task) => {
    if (!matches(task.title, task.category)) return;
    results.push({
      category: '任务',
      icon: 'tasks',
      title: task.title,
      sub: `${task.category} · ${task.done ? '已完成' : '进行中'}${task.due ? ` · 截止 ${task.due}` : ''}`,
      action: () => {
        closePalette();
        navigate('tasks');
      }
    });
  });

  const order = { 页面: 0, 快捷操作: 1, 笔记: 2, 任务: 3 };
  results.sort((a, b) => (order[a.category] ?? 9) - (order[b.category] ?? 9));
  return results.slice(0, 16);
}

function openPalette() {
  if (paletteLayer) return;
  palettePreviousFocus = document.activeElement;
  const shortcutLabel = platformConfig().isMac ? '⌘K' : 'Ctrl K';
  const layer = document.createElement('div');
  layer.className = 'palette-layer';
  layer.innerHTML = `
    <div class="palette-backdrop"></div>
    <section class="command-palette" role="dialog" aria-modal="true" aria-label="全局搜索">
      <div class="palette-input-row">
        ${icon('search', '', 18)}
        <input class="palette-input" id="palette-input" type="text" placeholder="搜索页面、笔记、任务，或输入一个动作…" autocomplete="off" spellcheck="false">
        <span class="kbd">Esc</span>
      </div>
      <div class="palette-results" id="palette-results" role="listbox"></div>
      <div class="palette-foot">
        <span><span class="kbd">↑</span><span class="kbd">↓</span> 选择</span>
        <span><span class="kbd">↵</span> 打开</span>
        <span><span class="kbd">${shortcutLabel}</span> 再次呼出</span>
      </div>
    </section>
  `;
  document.getElementById('overlays')?.appendChild(layer);
  paletteLayer = layer;
  document.addEventListener('keydown', onPaletteGlobalKey);

  const input = layer.querySelector('#palette-input');
  const resultsEl = layer.querySelector('#palette-results');
  let items = [];
  let selectedIndex = 0;

  const runSelected = () => {
    const item = items[selectedIndex];
    if (item) item.action();
  };

  const draw = () => {
    if (!items.length) {
      resultsEl.innerHTML = `<div class="palette-empty">没有找到匹配的内容，换一个关键词试试。</div>`;
      return;
    }
    let lastCategory = '';
    let html = '';
    items.forEach((item, index) => {
      if (item.category !== lastCategory) {
        html += `<div class="palette-group-label">${escapeHTML(item.category)}</div>`;
        lastCategory = item.category;
      }
      html += `<button type="button" class="palette-item${index === selectedIndex ? ' is-selected' : ''}" data-palette-index="${index}" role="option" aria-selected="${index === selectedIndex}">
        <span class="palette-item-icon">${icon(item.icon, '', 16)}</span>
        <span class="palette-item-copy">
          <span class="palette-item-title">${escapeHTML(item.title)}</span>
          <span class="palette-item-sub">${escapeHTML(item.sub || '')}</span>
        </span>
        ${index === selectedIndex ? icon('arrowRight', '', 14) : ''}
      </button>`;
    });
    resultsEl.innerHTML = html;
  };

  const refresh = () => {
    items = paletteItems(input.value);
    selectedIndex = 0;
    draw();
  };

  input.addEventListener('input', refresh);
  layer.querySelector('.palette-backdrop')?.addEventListener('click', closePalette);
  resultsEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-palette-index]');
    if (!button) return;
    selectedIndex = Number(button.dataset.paletteIndex);
    runSelected();
  });
  resultsEl.addEventListener('mousemove', (event) => {
    const button = event.target.closest('[data-palette-index]');
    if (!button) return;
    const index = Number(button.dataset.paletteIndex);
    if (index !== selectedIndex) {
      selectedIndex = index;
      draw();
    }
  });
  layer.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePalette();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (items.length) {
        selectedIndex = (selectedIndex + 1) % items.length;
        draw();
        resultsEl.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length) {
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
        draw();
        resultsEl.querySelector('.is-selected')?.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      runSelected();
    }
  });
  refresh();
  requestAnimationFrame(() => input.focus());
}

function registerGlobalShortcuts() {
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && (event.key === 'k' || event.key === 'K')) {
      event.preventDefault();
      if (paletteLayer) closePalette();
      else openPalette();
    }
  });
}

function applySoundState() {
  const settings = store.state.settings;
  sound.configure(settings.sound);
}

function syncFromImportedState() {
  applyAppearance();
  applySoundState();
  timer.syncFromStore();
}

function hideBootScreen() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  requestAnimationFrame(() => {
    boot.classList.add('is-hidden');
    setTimeout(() => boot.remove(), 650);
  });
}

function showFatal(error) {
  console.error('[LumaDesk] init failed:', error);
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.remove('is-hidden');
  const sub = boot.querySelector('.boot-sub');
  if (sub) sub.textContent = `启动失败：${error?.message || String(error)}`;
}

const appContext = {
  store,
  sound,
  timer,
  icon,
  navigate,
  toggleSidebar,
  openPalette,
  applyAppearance,
  showToast,
  openModal,
  confirmDialog,
  MODULES,
  ROUTES
};

async function init() {
  try {
    await store.init();
  } catch (error) {
    showFatal(error);
    return;
  }

  // Version and timer state are owned by the store; the shell is a pure view over it.
  renderShell();
  applyAppearance();
  applySoundState();
  timer.syncFromStore();
  updateShellChrome();
  renderRoute();
  registerGlobalShortcuts();

  window.addEventListener('hashchange', () => renderRoute());
  store.subscribe((kind) => {
    updateShellChrome();
    if (kind === 'replace' || kind === 'reset') syncFromImportedState();
  });

  const tick = () => {
    if (paletteLayer) return;
    // Keeps long-running timers crisp when the window returns from the background.
    timer.emit('heartbeat');
  };
  setInterval(tick, 1000);

  window.addEventListener('beforeunload', () => {
    timer.persistCurrent();
    store.save();
    store.flush?.();
  });

  window.addEventListener('luma:apply-settings', () => {
    applyAppearance();
    applySoundState();
  });

  window.addEventListener('luma:route', (event) => {
    if (event.detail?.route) navigate(event.detail.route);
  });

  hideBootScreen();
}

init();
