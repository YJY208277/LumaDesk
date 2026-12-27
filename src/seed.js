import { dateKey, nowISO, uid } from './utils.js';

export const MOODS = [
  { id: 'calm', emoji: '😌', label: '平静专注', tone: '#6f8d77' },
  { id: 'fulfilled', emoji: '😊', label: '充实满足', tone: '#c28a55' },
  { id: 'proud', emoji: '🤩', label: '小有成就', tone: '#c5a24d' },
  { id: 'tired', emoji: '😮‍💨', label: '略显疲惫', tone: '#8b8f9a' },
  { id: 'recharge', emoji: '🔋', label: '需要充电', tone: '#8a7a9b' }
];

export const WALLPAPERS = [
  { id: 'alpine', name: '窗边书房', desc: '晨光落在书桌与窗外的山影', src: './assets/scenes/study-window.jpg', accent: '#b1885c' },
  { id: 'dawn', name: '山间露台', desc: '远山与松林之间的一杯咖啡', src: './assets/scenes/forest-terrace.jpg', accent: '#6f8370' },
  { id: 'lake', name: '林间工作台', desc: '被柔光和松林包围的一人书桌', src: './assets/scenes/forest-desk.jpg', accent: '#7e927f' },
  { id: 'dune', name: '山景木屋', desc: '大窗外，雪峰与云安静相对', src: './assets/scenes/cabin-view.jpg', accent: '#8798a1' }
];

export const ACCENTS = [
  { id: 'forest', name: '松林绿', accent: '#3f6654', deep: '#2b4738', soft: '#e2ebdd', warm: '#c08a5d', glow: '#dfe9d7' },
  { id: 'amber', name: '琥珀棕', accent: '#986238', deep: '#6f4628', soft: '#f1e4d3', warm: '#5e7d6b', glow: '#f3e8d8' },
  { id: 'ocean', name: '远山蓝', accent: '#416a7c', deep: '#2d4d5d', soft: '#dfeaf0', warm: '#b3835d', glow: '#deeaf0' },
  { id: 'plum', name: '暮云紫', accent: '#7c566b', deep: '#5b3d4f', soft: '#eee2e9', warm: '#b08161', glow: '#eee2e9' },
  { id: 'ink', name: '墨色灰', accent: '#45514d', deep: '#303b37', soft: '#e4e7e3', warm: '#b18b64', glow: '#e7e9e4' },
  { id: 'cobalt', name: '书页蓝', accent: '#3e5e84', deep: '#2e4664', soft: '#e0e8f2', warm: '#bd8b62', glow: '#e2e9f2' }
];

export const TASK_CATEGORIES = ['论文', '学习', '复习', '生活', '其他'];
export const PRIORITIES = [
  { id: 'high', label: '高优先级', short: '高', color: '#b65c4d' },
  { id: 'medium', label: '中优先级', short: '中', color: '#bd8c4e' },
  { id: 'low', label: '低优先级', short: '低', color: '#70857a' }
];

// A brand-new workspace is intentionally empty: no fabricated study history,
// tasks, notes or check-ins. The interface fills in as the user actually uses it.
export function createSeedData(now = new Date()) {
  const settings = {
    accent: 'forest',
    wallpaper: 'alpine',
    focusMinutes: 30,
    shortBreak: 5,
    longBreak: 15,
    dailyGoalMinutes: 120,
    chime: true,
    sidebarCollapsed: false,
    hiddenModules: [],
    playerOpen: false,
    extensions: {
      focusMusic: true,
      paperGrain: true,
      focusNotifications: true
    },
    sound: {
      volume: 0.72,
      trackId: 'snow',
      ambients: []
    }
  };

  return {
    meta: {
      version: 1,
      createdAt: nowISO(now),
      savedAt: Date.now(),
      seededOn: dateKey(now),
      app: 'LumaDesk'
    },
    profile: {
      name: '瑾瑜',
      tagline: '计算机科学 · 本科在读',
      monogram: '瑜'
    },
    settings,
    ui: {
      openNoteId: null,
      notesFolder: '全部',
      selectedMapId: null,
      selectedFlowId: null,
      selectedDeckId: null
    },
    tasks: [],
    sessions: [],
    checkins: {},
    notes: [],
    maps: [],
    flows: [],
    decks: [],
    countdowns: [],
    habits: { waterGoal: 8, water: {}, items: [] },
    timer: {
      mode: 'focus',
      durationSec: settings.focusMinutes * 60,
      remainingSec: settings.focusMinutes * 60,
      status: 'idle',
      startedAt: null,
      taskLabel: '自由专注'
    },
    pluginLab: {
      name: '',
      idea: '',
      permissions: ['本地存储', '系统通知']
    }
  };
}

export function defaultCheckinNoteFor(today = new Date()) {
  return '';
}

export function makeId(prefix = 'id') {
  return uid(prefix);
}
