export const DAY_MS = 86400000;

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export function pad(value, length = 2) {
  return String(value).padStart(length, '0');
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function escapeHTML(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function escapeAttr(value = '') {
  return escapeHTML(value);
}

export function dayStart(value = new Date()) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function dateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromKey(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDays(value, amount) {
  const date = value instanceof Date ? new Date(value) : fromKey(value);
  date.setDate(date.getDate() + amount);
  return date;
}

export function addMinutes(value, minutes) {
  return new Date(new Date(value).getTime() + minutes * 60000);
}

export function startOfWeek(value = new Date()) {
  const date = dayStart(value);
  const offset = (date.getDay() + 6) % 7;
  return addDays(date, -offset);
}

export function daysBetweenKeys(a, b) {
  const [ay, am, ad] = String(a).split('-').map(Number);
  const [by, bm, bd] = String(b).split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY_MS);
}

export function daysUntil(key) {
  return daysBetweenKeys(dateKey(), key);
}

export function isSameDay(a, b) {
  return dateKey(a) === dateKey(b);
}

export function weekdayCN(value = new Date()) {
  const date = value instanceof Date ? value : fromKey(value);
  return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][date.getDay()];
}

export function weekdayShort(value = new Date()) {
  const date = value instanceof Date ? value : fromKey(value);
  return ['日', '一', '二', '三', '四', '五', '六'][date.getDay()];
}

export function formatDateCN(value = new Date(), options = {}) {
  const date = value instanceof Date ? value : fromKey(value);
  const { year = false, weekday = false, short = false } = options;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  let text = short ? `${month}/${day}` : `${month}月${day}日`;
  if (year) text = `${date.getFullYear()}年${text}`;
  if (weekday) text += ` · ${weekdayCN(date)}`;
  return text;
}

export function formatDateInput(value = new Date()) {
  return dateKey(value);
}

export function formatFullDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${weekdayCN(date)}`;
}

export function formatTimer(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

export function formatMinutes(minutes) {
  const value = Math.max(0, Math.round(Number(minutes) || 0));
  if (value < 60) return `${value} 分钟`;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return rest ? `${hours} 小时 ${rest} 分` : `${hours} 小时`;
}

export function formatMinutesCompact(minutes) {
  const value = Math.max(0, Math.round(Number(minutes) || 0));
  if (value < 60) return `${value}m`;
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function relativeTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  if (Number.isNaN(diff)) return '';
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  const dayDiff = daysBetweenKeys(dateKey(date), dateKey(now));
  if (dayDiff === 1) return '昨天';
  if (dayDiff > 1 && dayDiff < 7) return `${dayDiff} 天前`;
  return formatDateCN(date, { year: date.getFullYear() !== now.getFullYear() });
}

export function greetingForHour(hour = new Date().getHours()) {
  if (hour < 5) return '夜深了';
  if (hour < 9) return '早上好';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export function debounce(fn, delay = 200) {
  let timer = null;
  let lastArgs = null;
  const debounced = (...args) => {
    lastArgs = args;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...lastArgs);
    }, delay);
  };
  debounced.flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    fn(...(lastArgs || []));
  };
  debounced.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return debounced;
}

export function sum(values) {
  return values.reduce((total, value) => total + (Number(value) || 0), 0);
}

export function sumBy(items, getter) {
  return sum(items.map(getter));
}

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object') return clone(base);
  if (Array.isArray(base) || Array.isArray(patch)) return clone(patch);
  const output = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const baseValue = base?.[key];
    if (Array.isArray(value) || value === null || typeof value !== 'object') {
      output[key] = clone(value);
    } else if (baseValue && typeof baseValue === 'object' && !Array.isArray(baseValue)) {
      output[key] = deepMerge(baseValue, value);
    } else {
      output[key] = clone(value);
    }
  }
  return output;
}

export function stripHTML(html = '') {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') return String(html).replace(/<[^>]+>/g, '');
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'UL', 'OL', 'LI',
  'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'CODE', 'PRE', 'A', 'SPAN', 'DIV',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD'
]);
const DROP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'SVG', 'MATH',
  'FORM', 'BUTTON', 'TEXTAREA', 'SELECT', 'INPUT', 'IMG', 'VIDEO', 'AUDIO', 'CANVAS',
  'TEMPLATE', 'NOSCRIPT'
]);

export function sanitizeHTML(html = '') {
  if (typeof DOMParser === 'undefined') return escapeHTML(html);
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';
  const walk = (node) => {
    const children = Array.from(node.children);
    for (const el of children) {
      const tag = el.tagName;
      if (DROP_TAGS.has(tag)) {
        el.remove();
        continue;
      }
      if (!ALLOWED_TAGS.has(tag)) {
        el.replaceWith(...Array.from(el.childNodes));
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const value = attr.value;
        const keep =
          (name === 'data-type' || name === 'data-checked') && ['UL', 'LI', 'DIV'].includes(tag) ||
          (tag === 'A' && ['href', 'title', 'target', 'rel'].includes(name)) ||
          (['TD', 'TH'].includes(tag) && ['colspan', 'rowspan'].includes(name));
        if (!keep) el.removeAttribute(attr.name);
        else if (tag === 'A' && name === 'href' && !/^(https?:|mailto:)/i.test(value.trim())) el.removeAttribute('href');
      }
      if (tag === 'A' && el.getAttribute('href')) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
      walk(el);
    }
  };
  walk(root);
  return root.innerHTML;
}

export function monthMatrix(year, monthIndex) {
  const first = new Date(year, monthIndex, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = addDays(start, index);
    return {
      date,
      key: dateKey(date),
      day: date.getDate(),
      inMonth: date.getMonth() === monthIndex,
      isToday: dateKey(date) === dateKey()
    };
  });
}

export function splitMinutes(total, chunkMax = 45) {
  const parts = [];
  let remaining = Math.round(total);
  while (remaining > 0) {
    const chunk = Math.min(chunkMax, remaining);
    parts.push(chunk);
    remaining -= chunk;
  }
  return parts;
}

export function prettyNumber(value) {
  return new Intl.NumberFormat('zh-CN').format(Number(value) || 0);
}

export function formatMonthLabel(year, monthIndex) {
  return `${year}年${monthIndex + 1}月`;
}

export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy copy
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  textarea.remove();
  return ok;
}

export function downloadText(filename, text, mime = 'application/json') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function nowISO(now = new Date()) {
  return new Date(now).toISOString();
}

export function safeJsonParse(raw, fallback = null) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function clampPercent(value) {
  return clamp(Math.round(Number(value) || 0), 0, 100);
}

export function getWeekdayLabels() {
  return ['一', '二', '三', '四', '五', '六', '日'];
}

export function truncate(text = '', length = 80) {
  const value = String(text);
  return value.length > length ? `${value.slice(0, length)}…` : value;
}
