import { createSeedData, WALLPAPERS } from './seed.js';
import {
  clone, deepMerge, isPlainObject, sanitizeHTML, safeJsonParse
} from './utils.js';

const STORAGE_KEY = 'lumadesk.state.v1';

function normalizeSettings(settings, defaults) {
  const next = isPlainObject(settings) ? { ...settings } : {};
  next.accent = typeof next.accent === 'string' ? next.accent : defaults.accent;
  next.wallpaper = WALLPAPERS.some((item) => item.id === next.wallpaper) ? next.wallpaper : defaults.wallpaper;
  next.focusMinutes = Math.min(240, Math.max(1, Math.round(Number(next.focusMinutes) || defaults.focusMinutes)));
  next.shortBreak = Math.min(60, Math.max(1, Math.round(Number(next.shortBreak) || defaults.shortBreak)));
  next.longBreak = Math.min(120, Math.max(1, Math.round(Number(next.longBreak) || defaults.longBreak)));
  next.dailyGoalMinutes = Math.min(720, Math.max(10, Math.round(Number(next.dailyGoalMinutes) || defaults.dailyGoalMinutes)));
  next.chime = Boolean(next.chime);
  next.sidebarCollapsed = Boolean(next.sidebarCollapsed);
  next.playerOpen = next.playerOpen !== false;
  next.hiddenModules = Array.isArray(next.hiddenModules) ? next.hiddenModules.filter((item) => typeof item === 'string') : [];
  const extensionDefaults = defaults.extensions || {};
  const extensionSource = isPlainObject(next.extensions) ? next.extensions : {};
  next.extensions = {
    focusMusic: extensionSource.focusMusic ?? extensionDefaults.focusMusic ?? true,
    paperGrain: extensionSource.paperGrain ?? extensionDefaults.paperGrain ?? true,
    focusNotifications: extensionSource.focusNotifications ?? extensionDefaults.focusNotifications ?? true
  };
  const soundDefaults = defaults.sound;
  next.sound = {
    volume: Math.min(1, Math.max(0, Number(next.sound?.volume ?? soundDefaults.volume))),
    trackId: typeof next.sound?.trackId === 'string' ? next.sound.trackId : soundDefaults.trackId,
    ambients: Array.isArray(next.sound?.ambients) ? next.sound.ambients : soundDefaults.ambients
  };
  return next;
}

function normalizeState(data) {
  const defaults = createSeedData();
  if (!isPlainObject(data)) return defaults;
  const merged = deepMerge(defaults, data);

  for (const key of ['tasks', 'sessions', 'notes', 'maps', 'flows', 'decks', 'countdowns']) {
    if (!Array.isArray(merged[key])) merged[key] = clone(defaults[key]);
  }
  if (!isPlainObject(merged.profile)) merged.profile = clone(defaults.profile);
  if (!isPlainObject(merged.ui)) merged.ui = clone(defaults.ui);
  if (!isPlainObject(merged.checkins)) merged.checkins = clone(defaults.checkins);
  if (!isPlainObject(merged.habits)) merged.habits = clone(defaults.habits);
  if (!isPlainObject(merged.timer)) merged.timer = clone(defaults.timer);
  if (!isPlainObject(merged.pluginLab)) merged.pluginLab = clone(defaults.pluginLab);
  if (!isPlainObject(merged.meta)) merged.meta = clone(defaults.meta);

  merged.settings = normalizeSettings(merged.settings, defaults.settings);

  // Validate the habit model without losing user records.
  if (!isPlainObject(merged.habits.water)) merged.habits.water = {};
  merged.habits.waterGoal = Math.min(20, Math.max(1, Math.round(Number(merged.habits.waterGoal) || defaults.habits.waterGoal)));
  if (!Array.isArray(merged.habits.items)) merged.habits.items = clone(defaults.habits.items);
  merged.habits.items = merged.habits.items
    .filter((item) => isPlainObject(item) && typeof item.id === 'string')
    .map((item) => ({
      id: item.id,
      name: typeof item.name === 'string' ? item.name : '新习惯',
      emoji: typeof item.emoji === 'string' ? item.emoji : '✨',
      color: typeof item.color === 'string' ? item.color : '#6f8d77',
      records: isPlainObject(item.records) ? item.records : {},
      createdAt: item.createdAt || new Date().toISOString()
    }));

  merged.notes = merged.notes
    .filter((note) => isPlainObject(note) && typeof note.id === 'string')
    .map((note) => ({
      ...note,
      id: note.id,
      folder: typeof note.folder === 'string' ? note.folder : '未分类',
      title: typeof note.title === 'string' ? note.title : '未命名笔记',
      tags: Array.isArray(note.tags) ? note.tags.filter((tag) => typeof tag === 'string') : [],
      favorite: Boolean(note.favorite),
      html: sanitizeHTML(typeof note.html === 'string' ? note.html : ''),
      createdAt: note.createdAt || new Date().toISOString(),
      updatedAt: note.updatedAt || note.createdAt || new Date().toISOString()
    }));

  merged.maps = merged.maps
    .filter((map) => isPlainObject(map) && map.nodes && typeof map.nodes.id === 'string')
    .map((map) => ({
      id: map.id || `map_${Date.now()}`,
      title: typeof map.title === 'string' ? map.title : '未命名导图',
      updatedAt: map.updatedAt || new Date().toISOString(),
      nodes: map.nodes
    }));
  merged.flows = merged.flows.filter((flow) => isPlainObject(flow) && Array.isArray(flow.nodes) && Array.isArray(flow.edges));
  merged.decks = merged.decks
    .filter((deck) => isPlainObject(deck) && Array.isArray(deck.cards))
    .map((deck) => ({
      ...deck,
      id: deck.id || `deck_${Date.now()}`,
      name: typeof deck.name === 'string' ? deck.name : '未命名卡组',
      description: typeof deck.description === 'string' ? deck.description : '',
      color: typeof deck.color === 'string' ? deck.color : '#607f6c',
      cards: deck.cards.filter((cardItem) => isPlainObject(cardItem) && typeof cardItem.front === 'string')
    }));

  merged.tasks = merged.tasks
    .filter((task) => isPlainObject(task) && typeof task.title === 'string')
    .map((task) => ({
      ...task,
      id: task.id || `task_${Date.now()}`,
      category: task.category || '其他',
      priority: ['high', 'medium', 'low'].includes(task.priority) ? task.priority : 'medium',
      done: Boolean(task.done),
      subtasks: Array.isArray(task.subtasks)
        ? task.subtasks.filter((item) => isPlainObject(item) && typeof item.title === 'string')
        : []
    }));

  merged.sessions = merged.sessions.filter((item) => isPlainObject(item) && item.date && Number(item.minutes) > 0)
    .map((item) => ({
      ...item,
      id: item.id || `session_${Date.now()}`,
      minutes: Math.max(1, Math.round(Number(item.minutes) || 0))
    }));

  merged.checkins = Object.fromEntries(
    Object.entries(merged.checkins)
      .filter(([key, value]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && isPlainObject(value))
      .map(([key, value]) => [key, {
        mood: typeof value.mood === 'string' ? value.mood : 'calm',
        note: typeof value.note === 'string' ? value.note : '',
        ts: value.ts || new Date().toISOString()
      }])
  );

  merged.countdowns = merged.countdowns
    .filter((item) => isPlainObject(item) && typeof item.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date || ''))
    .map((item) => ({
      ...item,
      id: item.id || `count_${Date.now()}`,
      note: typeof item.note === 'string' ? item.note : '',
      color: typeof item.color === 'string' ? item.color : '#a8624f',
      pinned: Boolean(item.pinned),
      createdAt: item.createdAt || new Date().toISOString()
    }));

  const timer = merged.timer;
  if (!['focus', 'short', 'long', 'counter'].includes(timer.mode)) timer.mode = 'focus';
  if (!['idle', 'running', 'paused'].includes(timer.status)) timer.status = 'idle';
  if (!Number.isFinite(Number(timer.remainingSec)) || Number(timer.remainingSec) < 0) timer.remainingSec = 0;
  timer.remainingSec = Number(timer.remainingSec);
  if (timer.mode === 'counter') {
    timer.durationSec = 0;
  } else if (!Number.isFinite(Number(timer.durationSec)) || Number(timer.durationSec) <= 0) {
    const minutes = timer.mode === 'focus' ? merged.settings.focusMinutes : timer.mode === 'short' ? merged.settings.shortBreak : merged.settings.longBreak;
    timer.durationSec = minutes * 60;
    if (timer.status === 'idle') timer.remainingSec = timer.durationSec;
  }
  if (!Number.isFinite(Number(timer.startedAt))) timer.startedAt = null;

  if (!merged.notes.some((note) => note.id === merged.ui.openNoteId)) {
    merged.ui.openNoteId = merged.notes[0]?.id || null;
  }
  if (!merged.maps.some((map) => map.id === merged.ui.selectedMapId)) {
    merged.ui.selectedMapId = merged.maps[0]?.id || null;
  }
  if (!merged.flows.some((flow) => flow.id === merged.ui.selectedFlowId)) {
    merged.ui.selectedFlowId = merged.flows[0]?.id || null;
  }
  if (!merged.decks.some((deck) => deck.id === merged.ui.selectedDeckId)) {
    merged.ui.selectedDeckId = merged.decks[0]?.id || null;
  }

  merged.meta = {
    ...defaults.meta,
    ...merged.meta,
    version: 1,
    app: 'LumaDesk'
  };
  if (!Number.isFinite(Number(merged.meta.savedAt))) merged.meta.savedAt = Date.now();
  return merged;
}

class Store {
  constructor() {
    this.state = null;
    this.isDesktop = Boolean(window.lumaDesktop?.isDesktop);
    this.filePath = '';
    this.dataDir = '';
    this.lastSavedAt = 0;
    this.listeners = new Set();
    this.saveTimer = null;
    this.writing = false;
    this.writeAgain = false;
  }

  async init() {
    const defaults = createSeedData();
    let stored = null;
    let readError = false;
    let dataPath = '';
    let dataDir = '';
    if (this.isDesktop) {
      try {
        const result = await window.lumaDesktop.readStore();
        stored = result?.data || null;
        readError = Boolean(result?.error);
        dataPath = result?.path || '';
        dataDir = result?.dir || '';
      } catch (error) {
        console.warn('[LumaDesk] desktop read failed', error);
        readError = true;
      }
    }
    let local = null;
    try {
      local = safeJsonParse(localStorage.getItem(STORAGE_KEY));
    } catch {
      local = null;
    }
    // The synchronous localStorage copy protects against closing during the tiny IPC debounce.
    if (local && stored) {
      const localStamp = Number(local?.meta?.savedAt) || 0;
      const fileStamp = Number(stored?.meta?.savedAt) || 0;
      if (localStamp > fileStamp + 50) stored = local;
    } else if (!stored && local) {
      stored = local;
    }
    if (!stored) stored = defaults;
    this.state = normalizeState(stored);
    this.filePath = dataPath;
    this.dataDir = dataDir;
    this.lastSavedAt = Number(this.state.meta.savedAt) || Date.now();
    if (this.isDesktop && !readError && !local) {
      this.save({ immediate: true });
    } else if (!this.isDesktop && !local) {
      this.save({ immediate: true });
    }
    this.emit('init');
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(kind = 'change') {
    for (const listener of this.listeners) {
      try { listener(kind, this.state); } catch (error) { console.warn('[LumaDesk] store listener error', error); }
    }
  }

  save(options = {}) {
    if (!this.state) return;
    const stamp = Date.now();
    this.state.meta.savedAt = stamp;
    this.lastSavedAt = stamp;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // The desktop file remains the primary persistence layer.
    }
    if (this.isDesktop) {
      if (options.immediate) {
        if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
        this._writeToDesktop();
      } else {
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => {
          this.saveTimer = null;
          this._writeToDesktop();
        }, 120);
      }
    }
    this.emit('save');
  }

  async _writeToDesktop() {
    if (!this.isDesktop || !window.lumaDesktop) return;
    if (this.writing) {
      this.writeAgain = true;
      return;
    }
    this.writing = true;
    try {
      const result = await window.lumaDesktop.writeStore(this.state);
      if (result?.ok) this.lastSavedAt = result.savedAt || this.lastSavedAt;
      else console.warn('[LumaDesk] saving failed:', result?.error);
    } catch (error) {
      console.warn('[LumaDesk] saving failed:', error);
    } finally {
      this.writing = false;
      if (this.writeAgain) {
        this.writeAgain = false;
        this.save({ immediate: true });
      }
    }
  }

  async flush() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.isDesktop) await this._writeToDesktop();
  }

  replace(incoming) {
    this.state = normalizeState(incoming);
    this.save({ immediate: true });
    this.emit('replace');
  }

  reset() {
    this.state = createSeedData();
    this.state.meta.savedAt = Date.now();
    this.lastSavedAt = this.state.meta.savedAt;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)); } catch { /* ignore */ }
    this.save({ immediate: true });
    this.emit('reset');
  }
}

export const store = new Store();
export { normalizeState };
