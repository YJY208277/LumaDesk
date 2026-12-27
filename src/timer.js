import { store } from './store.js';
import { sound } from './sound.js';
import { dateKey, nowISO, uid } from './utils.js';
import { showToast } from './ui.js';

export const TIMER_MODES = ['focus', 'short', 'long', 'counter'];
export const TIMER_MODE_LABELS = { focus: '专注', short: '短休', long: '长休', counter: '正计时' };

function notifyCompletion(title, body) {
  if (store.state.settings?.extensions?.focusNotifications === false) return;
  try {
    if (window.lumaDesktop?.notify) {
      window.lumaDesktop.notify(title, body).catch(() => {});
      return;
    }
    if (!('Notification' in window)) return;
    const show = () => new Notification(title, { body });
    if (Notification.permission === 'granted') show();
    else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then((permission) => {
        if (permission === 'granted') show();
      }).catch(() => {});
    }
  } catch {
    // Notifications are a convenience; the in-app toast still reports completion.
  }
}

class TimerController {
  constructor() {
    this.interval = null;
    this.endsAt = null;
    this.counterBase = null;
    this.listeners = new Set();
    this.lastEmitted = null;
    this.lastPersistAt = 0;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(kind = 'tick') {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) {
      try { listener(kind, snapshot); } catch (error) { console.warn('[LumaDesk] timer listener failed:', error); }
    }
  }

  snapshot() {
    const t = store.state?.timer;
    if (!t) return null;
    return {
      mode: t.mode,
      status: t.status,
      remainingSec: this.getRemaining(),
      durationSec: t.durationSec,
      taskLabel: t.taskLabel || '自由专注'
    };
  }

  getRemaining() {
    const t = store.state?.timer;
    if (!t) return 0;
    if (t.mode === 'counter') {
      if (t.status === 'running' && this.counterBase != null) {
        return Math.max(0, Math.floor((Date.now() - this.counterBase) / 1000));
      }
      return Math.max(0, Number(t.remainingSec) || 0);
    }
    if (t.status === 'running' && this.endsAt) {
      return Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000));
    }
    return Math.max(0, Number(t.remainingSec) || 0);
  }

  elapsedSeconds() {
    const t = store.state.timer;
    if (t.mode === 'counter') return this.getRemaining();
    if (t.status === 'idle') return 0;
    return Math.max(0, (Number(t.durationSec) || 0) - this.getRemaining());
  }

  durationForMode(mode) {
    const settings = store.state.settings;
    if (mode === 'focus') return Math.max(1, Number(settings.focusMinutes) || 30) * 60;
    if (mode === 'short') return Math.max(1, Number(settings.shortBreak) || 5) * 60;
    if (mode === 'long') return Math.max(1, Number(settings.longBreak) || 15) * 60;
    return 0;
  }

  ensureInterval() {
    if (this.interval) return;
    this.interval = setInterval(() => this.tick(), 250);
  }

  stopInterval() {
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }

  syncFromStore() {
    const t = store.state?.timer;
    if (!t) return;
    if (t.mode !== 'counter' && t.mode !== 'focus' && t.mode !== 'short' && t.mode !== 'long') t.mode = 'focus';
    if (!['idle', 'running', 'paused'].includes(t.status)) t.status = 'idle';
    if (t.status === 'running') {
      if (t.mode === 'counter') {
        if (this.counterBase == null) this.counterBase = Date.now() - (Number(t.remainingSec) || 0) * 1000;
      } else if (!this.endsAt) {
        this.endsAt = Date.now() + (Number(t.remainingSec) || 0) * 1000;
      }
      this.ensureInterval();
    } else {
      this.endsAt = null;
      this.counterBase = null;
      this.stopInterval();
    }
    this.lastEmitted = null;
    this.emit('sync');
  }

  start() {
    const t = store.state.timer;
    if (t.status === 'running') return;
    if (t.mode === 'counter') {
      if (t.status === 'idle') t.remainingSec = 0;
      this.counterBase = Date.now() - (Number(t.remainingSec) || 0) * 1000;
      this.endsAt = null;
    } else {
      if (t.status === 'idle' && (!Number(t.remainingSec) || Number(t.remainingSec) <= 0)) {
        if (!Number(t.durationSec) || Number(t.durationSec) <= 0) t.durationSec = this.durationForMode(t.mode);
        t.remainingSec = t.durationSec;
      }
      if (!Number(t.durationSec) || Number(t.durationSec) <= 0) t.durationSec = this.durationForMode(t.mode);
      this.endsAt = Date.now() + Math.max(0, Number(t.remainingSec) || 0) * 1000;
      this.counterBase = null;
    }
    if (t.status === 'idle') t.startedAt = nowISO();
    t.status = 'running';
    this.lastPersistAt = 0;
    this.lastEmitted = null;
    store.save();
    this.ensureInterval();
    this.emit('start');
  }

  pause() {
    const t = store.state.timer;
    if (t.status !== 'running') return;
    t.remainingSec = this.getRemaining();
    t.status = 'paused';
    this.endsAt = null;
    this.counterBase = null;
    this.stopInterval();
    store.save();
    this.emit('pause');
  }

  resume() {
    const t = store.state.timer;
    if (t.status !== 'paused') return;
    if (t.mode === 'counter') {
      this.counterBase = Date.now() - (Number(t.remainingSec) || 0) * 1000;
      this.endsAt = null;
    } else {
      if (!Number(t.remainingSec) || Number(t.remainingSec) <= 0) {
        t.durationSec = this.durationForMode(t.mode);
        t.remainingSec = t.durationSec;
      }
      this.endsAt = Date.now() + Number(t.remainingSec) * 1000;
      this.counterBase = null;
    }
    t.status = 'running';
    this.lastPersistAt = 0;
    this.lastEmitted = null;
    store.save();
    this.ensureInterval();
    this.emit('resume');
  }

  toggle() {
    const t = store.state.timer;
    if (t.status === 'running') this.pause();
    else if (t.status === 'paused') this.resume();
    else this.start();
  }

  reset() {
    const t = store.state.timer;
    t.status = 'idle';
    t.startedAt = null;
    if (t.mode === 'counter') {
      t.durationSec = 0;
      t.remainingSec = 0;
    } else {
      t.durationSec = this.durationForMode(t.mode) || Number(t.durationSec) || 0;
      t.remainingSec = t.durationSec;
    }
    this.endsAt = null;
    this.counterBase = null;
    this.stopInterval();
    this.lastEmitted = null;
    store.save();
    this.emit('reset');
  }

  setMode(mode) {
    if (!TIMER_MODES.includes(mode)) return;
    const t = store.state.timer;
    t.mode = mode;
    t.status = 'idle';
    t.startedAt = null;
    this.endsAt = null;
    this.counterBase = null;
    if (mode === 'counter') {
      t.durationSec = 0;
      t.remainingSec = 0;
    } else {
      t.durationSec = this.durationForMode(mode);
      t.remainingSec = t.durationSec;
    }
    this.stopInterval();
    this.lastEmitted = null;
    store.save();
    this.emit('mode');
  }

  setTaskLabel(label) {
    const clean = String(label || '').trim() || '自由专注';
    store.state.timer.taskLabel = clean;
    store.save();
    this.emit('label');
  }

  tick() {
    const t = store.state?.timer;
    if (!t || t.status !== 'running') return;
    const remaining = this.getRemaining();
    if (t.mode === 'counter') {
      if (remaining !== this.lastEmitted) {
        this.lastEmitted = remaining;
        this.persistIfNeeded(remaining);
        this.emit('tick');
      }
      return;
    }
    if (remaining <= 0) {
      this.finishCurrent();
      return;
    }
    if (remaining !== this.lastEmitted) {
      this.lastEmitted = remaining;
      this.persistIfNeeded(remaining);
      this.emit('tick');
    }
  }

  persistIfNeeded(currentRemaining) {
    const now = Date.now();
    if (now - this.lastPersistAt < 10000) return;
    const t = store.state.timer;
    if (!t || t.status !== 'running') return;
    t.remainingSec = currentRemaining;
    store.save();
    this.lastPersistAt = now;
  }

  persistCurrent() {
    const t = store.state?.timer;
    if (!t) return;
    if (t.status === 'running') t.remainingSec = this.getRemaining();
    store.save();
  }

  recordSession(minutes, label) {
    store.state.sessions.push({
      id: uid('s'),
      date: dateKey(),
      minutes: Math.max(1, Math.round(minutes)),
      label: label || '自由专注',
      ts: nowISO()
    });
  }

  finishCurrent() {
    const t = store.state.timer;
    if (!t || t.status !== 'running') return;
    const mode = t.mode;
    const wasFocus = mode === 'focus';
    const minutes = wasFocus
      ? Math.max(1, Math.round((Number(t.durationSec) || minutesForMode(t, this)) / 60))
      : 0;
    if (wasFocus) this.recordSession(minutes, t.taskLabel || '自由专注');
    if (store.state.settings.chime) {
      sound.chime().catch(() => {});
    }
    if (wasFocus) {
      const todayCount = store.state.sessions.filter((session) => session.date === dateKey()).length;
      const nextMode = todayCount > 0 && todayCount % 4 === 0 ? 'long' : 'short';
      t.mode = nextMode;
      t.durationSec = this.durationForMode(nextMode);
      t.remainingSec = t.durationSec;
      t.status = 'idle';
      t.startedAt = null;
      showToast(`专注完成 ${minutes} 分钟，已记入今日专注`, { duration: 3400 });
      notifyCompletion('专注完成', `${minutes} 分钟已记入今日专注。休息一下，再回来。`);
    } else {
      t.mode = 'focus';
      t.durationSec = this.durationForMode('focus');
      t.remainingSec = t.durationSec;
      t.status = 'idle';
      t.startedAt = null;
      showToast(mode === 'short' ? '短休结束，慢慢回到状态' : '长休结束，继续今天的一小步', { duration: 3000 });
      notifyCompletion('休息结束', '慢慢回到状态，继续今天的一小步。');
    }
    this.endsAt = null;
    this.counterBase = null;
    this.stopInterval();
    this.lastEmitted = null;
    store.save();
    this.emit('complete');
  }

  finishAndRecord() {
    const t = store.state.timer;
    if (!t || t.status === 'idle') return;
    const elapsed = this.elapsedSeconds();
    const isRest = t.mode === 'short' || t.mode === 'long';
    if (!isRest) {
      const minutes = Math.max(1, Math.round(elapsed / 60));
      if (elapsed >= 30) {
        this.recordSession(minutes, t.taskLabel || '专注');
        showToast(`已记录 ${minutes} 分钟专注`, { duration: 2600 });
      } else {
        showToast('这次专注不到半分钟，未计入记录', { type: 'info' });
      }
    }
    t.status = 'idle';
    t.startedAt = null;
    if (t.mode === 'counter') t.mode = 'focus';
    t.durationSec = this.durationForMode(t.mode);
    t.remainingSec = t.durationSec;
    this.endsAt = null;
    this.counterBase = null;
    this.stopInterval();
    this.lastEmitted = null;
    store.save();
    this.emit('manual-end');
  }
}

function minutesForMode(t, controller) {
  if (t.mode === 'short') return controller.durationForMode('short');
  if (t.mode === 'long') return controller.durationForMode('long');
  return controller.durationForMode('focus');
}

export const timer = new TimerController();
