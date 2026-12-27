import { store } from '../store.js';
import { icon } from '../icons.js';
import { timer, TIMER_MODE_LABELS } from '../timer.js';
import { sound, TRACKS, AMBIENTS } from '../sound.js';
import { WALLPAPERS } from '../seed.js';
import {
  addDays, dateKey, escapeHTML, formatDateCN, formatMinutes, formatTimer, weekdayCN
} from '../utils.js';
import { confirmDialog, showToast } from '../ui.js';

const MODE_HINTS = {
  focus: '把注意力放回眼前这一件事',
  short: '离开屏幕，喝口水，看看远处',
  long: '给大脑一段完整的休息时间',
  counter: '不设终点，按自己的节奏慢慢来'
};

const MODE_VERB = {
  focus: ['开始专注', '正在专注', '专注已暂停'],
  short: ['开始短休', '短休中', '短休已暂停'],
  long: ['开始长休', '长休中', '长休已暂停'],
  counter: ['开始计时', '正在计时', '计时已暂停']
};

// The laptop display is baked into two of the scene photos.  Corners are
// stored in source-image coordinates (2400 x 1500), clockwise from top-left.
const LAPTOP_SCREENS = {
  alpine: {
    theme: 'dark',
    corners: [
      [1115 / 2400, 761 / 1500],
      [1648 / 2400, 766 / 1500],
      [1644 / 2400, 1079 / 1500],
      [1115 / 2400, 1053 / 1500]
    ]
  },
  dawn: {
    theme: 'light',
    corners: [
      [1169 / 2400, 878 / 1500],
      [1570 / 2400, 870 / 1500],
      [1576 / 2400, 1172 / 1500],
      [1171 / 2400, 1176 / 1500]
    ]
  }
};

function computeStreak(checkins) {
  let cursor = new Date();
  if (!checkins[dateKey(cursor)]) cursor = addDays(cursor, -1);
  let streak = 0;
  for (let i = 0; i < 3650; i += 1) {
    if (checkins[dateKey(cursor)]) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else break;
  }
  return streak;
}

function todayFocusMinutes() {
  const today = dateKey();
  return store.state.sessions.filter((session) => session.date === today).reduce((total, session) => total + session.minutes, 0);
}

function todaySessions() {
  const today = dateKey();
  return store.state.sessions.filter((session) => session.date === today);
}

function taskOptionsHtml() {
  const state = store.state;
  const current = state.timer.taskLabel || '自由专注';
  const openTasks = state.tasks.filter((task) => !task.done);
  const options = [{ label: '自由专注', value: '自由专注' }];
  openTasks.forEach((task) => options.push({ label: task.title, value: task.title }));
  if (!options.some((item) => item.value === current)) options.unshift({ label: current, value: current });
  return options.map((item) => `<option value="${escapeHTML(item.value)}"${item.value === current ? ' selected' : ''}>${escapeHTML(item.label)}</option>`).join('');
}

function musicPanelHtml() {
  const state = sound.getState();
  const track = TRACKS.find((item) => item.id === state.trackId) || TRACKS[0];
  return `
    <aside class="music-panel" id="music-panel" aria-label="专注音乐">
      <div class="music-head">
        <div>
          <div class="music-head-title">${icon('music', '', 16)} 专注音乐</div>
          <div class="music-head-sub">本地生成 · 无需联网</div>
        </div>
        <button type="button" class="icon-btn music-close" id="music-close" aria-label="收起音乐面板">${icon('x', '', 17)}</button>
      </div>
      <div class="music-now">
        <div class="music-cover" id="music-cover" style="--cover-a:${track.palette[0]};--cover-b:${track.palette[1]}">
          <span class="music-cover-ring"></span>
          <span class="music-cover-icon">${icon(track.icon, '', 22)}</span>
        </div>
        <div class="music-now-copy">
          <strong id="music-title">${escapeHTML(track.title)}</strong>
          <span id="music-subtitle">${escapeHTML(track.subtitle)}</span>
          <span class="music-now-tag">${icon('waves', '', 12)} <span id="music-playing-label">${state.playing ? '正在播放' : '准备播放'}</span></span>
        </div>
      </div>
      <div class="music-progress-row">
        <span id="music-elapsed">${formatTimer(state.elapsed)}</span>
        <div class="music-progress"><span id="music-progress-bar" style="width:${state.duration ? (state.elapsed / state.duration) * 100 : 0}%"></span></div>
        <span id="music-duration">${formatTimer(track.duration)}</span>
      </div>
      <div class="music-controls">
        <button type="button" class="music-skip prev" id="music-prev" aria-label="上一首">${icon('skip', '', 18)}</button>
        <button type="button" class="music-play-btn" id="music-play" aria-label="${state.playing ? '暂停' : '播放'}">${icon(state.playing ? 'pause' : 'play', '', 22)}</button>
        <button type="button" class="music-skip" id="music-next" aria-label="下一首">${icon('skip', '', 18)}</button>
      </div>
      <div class="music-section-label">氛围声 <span>可叠加</span></div>
      <div class="music-ambients">
        ${AMBIENTS.map((ambient) => `<button type="button" class="ambient-chip${state.ambients.includes(ambient.id) ? ' is-active' : ''}" data-ambient="${ambient.id}">${icon(ambient.icon, '', 14)} <span>${ambient.name}</span></button>`).join('')}
      </div>
      <div class="music-volume-row">
        <button type="button" class="icon-btn sm" id="music-mute" aria-label="静音或恢复音量">${icon(state.volume > 0 ? 'volume' : 'volumeX', '', 16)}</button>
        <input class="range music-volume" id="music-volume" type="range" min="0" max="1" step="0.01" value="${state.volume}" aria-label="音乐音量">
        <span class="music-volume-value" id="music-volume-value">${Math.round(state.volume * 100)}</span>
      </div>
      <div class="music-playlist-head"><span>窗边电台</span><span>${TRACKS.length} 首</span></div>
      <div class="music-playlist" id="music-playlist">
        ${TRACKS.map((item) => `<button type="button" class="music-track${item.id === state.trackId ? ' is-active' : ''}" data-track-id="${item.id}">
          <span class="track-art" style="--a:${item.palette[0]};--b:${item.palette[1]}"><span></span></span>
          <span class="track-copy"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.subtitle)}</span></span>
          <span class="track-side"><span class="track-duration">${formatTimer(item.duration)}</span><span class="track-eq">${icon(item.id === state.trackId && state.playing ? 'volume' : 'play', '', 13)}</span></span>
        </button>`).join('')}
      </div>
    </aside>
  `;
}

export default {
  fullBleed: true,

  render() {
    const state = store.state;
    const snap = timer.snapshot();
    const settings = state.settings;
    const wallpaper = WALLPAPERS.find((item) => item.id === settings.wallpaper) || WALLPAPERS[0];
    const statusLabel = snap.status === 'running'
      ? MODE_VERB[snap.mode][1]
      : snap.status === 'paused' ? MODE_VERB[snap.mode][2] : '准备开始';
    const digits = formatTimer(snap.remainingSec);
    const segment = todaySessions().length + 1;
    const panelOpen = settings.playerOpen === true;
    const desktop = Boolean(window.lumaDesktop?.isDesktop);
    const laptopScreen = LAPTOP_SCREENS[wallpaper.id] || null;
    const pageClasses = ['page', 'focus-page'];
    if (panelOpen) pageClasses.push('is-music-open');
    if (laptopScreen) pageClasses.push('has-laptop-display');

    return `
      <div class="${pageClasses.join(' ')}" data-focus-page>
        <div class="focus-laptop-display" id="focus-laptop-display" data-theme="${laptopScreen?.theme || 'dark'}" aria-hidden="true">
          <div class="laptop-display-inner">
            <div class="laptop-display-top">
              <span class="laptop-display-state"><i class="laptop-display-dot"></i><span id="laptop-display-state">${statusLabel}</span></span>
              <span class="laptop-display-brand">LumaDesk</span>
            </div>
            <div class="laptop-display-time" id="laptop-display-time">${digits}</div>
            <div class="laptop-display-bottom">
              <span class="laptop-display-task" id="laptop-display-task">${escapeHTML(state.timer.taskLabel || '自由专注')}</span>
              <span class="laptop-display-progress"><i id="laptop-display-progress"></i></span>
            </div>
          </div>
        </div>

        <header class="focus-topbar">
          <div class="focus-topbar-left">
            <button type="button" class="focus-back glass" id="focus-back" title="返回工作台">${icon('chevronLeft', '', 15)} <span>工作台</span></button>
            <span class="focus-date-pill">${icon('calendar', '', 13)} ${formatDateCN(new Date(), { weekday: true })}</span>
          </div>
          <div class="focus-topbar-right">
            <button type="button" class="focus-tool-btn glass" id="focus-wallpaper-switch" title="换一个场景 · 当前：${escapeHTML(wallpaper.name)}">${icon('mountain', '', 15)} <span>换场景</span></button>
            <button type="button" class="focus-tool-btn glass" id="focus-music-fab" title="专注音乐" aria-label="打开专注音乐" aria-expanded="${panelOpen}">${icon('music', '', 15)} <span>音乐</span></button>
            <button type="button" class="focus-tool-btn glass" id="focus-fullscreen" title="全屏">${icon('maximize', '', 15)} <span>全屏</span></button>
            ${desktop ? `<div class="focus-window-controls">
              <button type="button" class="focus-win-btn" data-focus-window="minimize" aria-label="最小化">${icon('minimize', '', 14)}</button>
              <button type="button" class="focus-win-btn" data-focus-window="maximize" id="focus-maximize" aria-label="最大化窗口">${icon('square', '', 13)}</button>
              <button type="button" class="focus-win-btn close" data-focus-window="close" aria-label="关闭窗口">${icon('x', '', 14)}</button>
            </div>` : ''}
          </div>
        </header>

        <div class="focus-dock">
          <div class="focus-mode-bar segmented on-dark" role="tablist" aria-label="计时模式">
            ${['focus', 'short', 'long', 'counter'].map((mode) => `<button type="button" role="tab" class="${snap.mode === mode ? 'is-active' : ''}" data-focus-mode="${mode}" aria-selected="${snap.mode === mode}">${TIMER_MODE_LABELS[mode]}</button>`).join('')}
          </div>

          <div class="timer-glass" id="timer-glass">
            <div class="timer-topline">
              <span class="timer-status"><span class="timer-live-dot${snap.status === 'running' ? ' is-live' : ''}"></span><span id="focus-status-label">${statusLabel}</span></span>
              <span class="timer-session">今日第 ${segment} 段</span>
            </div>
            <div class="timer-digits" id="focus-digits" role="timer" aria-live="off">${digits}</div>
            <div class="timer-hint" id="focus-mode-hint">${MODE_HINTS[snap.mode] || MODE_HINTS.focus}</div>
            <div class="timer-progress"><span id="focus-progress"></span></div>
            <div class="timer-meta-row">
              <span id="focus-mode-caption">${TIMER_MODE_LABELS[snap.mode]}模式</span>
              <span id="focus-elapsed"></span>
            </div>
            <label class="timer-task" id="focus-task-wrap">
              <span>${icon('target', '', 14)} 正在做</span>
              <select id="focus-task-select">${taskOptionsHtml()}</select>
            </label>
            <div class="timer-actions">
              <button type="button" class="timer-btn secondary" id="focus-reset">${icon('rotate', '', 15)} 重置</button>
              <button type="button" class="timer-btn main" id="focus-toggle">${icon(snap.status === 'running' ? 'pause' : 'play', '', 17)} <span>${snap.status === 'running' ? '暂停' : snap.status === 'paused' ? '继续' : MODE_VERB[snap.mode][0]}</span></button>
              <button type="button" class="timer-btn secondary" id="focus-end"${snap.status === 'idle' ? ' hidden' : ''}>${icon('check', '', 15)} <span>${snap.mode === 'focus' || snap.mode === 'counter' ? '结束并记录' : '结束休息'}</span></button>
            </div>
          </div>
        </div>

        ${musicPanelHtml()}
      </div>
    `;
  },

  mount(root, ctx) {
    const page = root.querySelector('[data-focus-page]');
    const panel = root.querySelector('#music-panel');
    const fab = root.querySelector('#focus-music-fab');
    const els = {
      laptopDisplay: root.querySelector('#focus-laptop-display'),
      laptopTime: root.querySelector('#laptop-display-time'),
      laptopState: root.querySelector('#laptop-display-state'),
      laptopTask: root.querySelector('#laptop-display-task'),
      laptopProgress: root.querySelector('#laptop-display-progress'),
      digits: root.querySelector('#focus-digits'),
      statusLabel: root.querySelector('#focus-status-label'),
      modeHint: root.querySelector('#focus-mode-hint'),
      progress: root.querySelector('#focus-progress'),
      modeCaption: root.querySelector('#focus-mode-caption'),
      elapsed: root.querySelector('#focus-elapsed'),
      toggle: root.querySelector('#focus-toggle'),
      reset: root.querySelector('#focus-reset'),
      end: root.querySelector('#focus-end'),
      taskWrap: root.querySelector('#focus-task-wrap'),
      taskSelect: root.querySelector('#focus-task-select'),
      liveDot: root.querySelector('.timer-live-dot'),
      segment: root.querySelector('.timer-session'),
      fullscreen: root.querySelector('#focus-fullscreen'),
      musicProgress: root.querySelector('#music-progress-bar'),
      musicElapsed: root.querySelector('#music-elapsed'),
      musicDuration: root.querySelector('#music-duration'),
      musicTitle: root.querySelector('#music-title'),
      musicSubtitle: root.querySelector('#music-subtitle'),
      musicPlay: root.querySelector('#music-play'),
      musicPlayingLabel: root.querySelector('#music-playing-label'),
      musicCover: root.querySelector('#music-cover'),
      musicCoverIcon: root.querySelector('.music-cover-icon'),
      volume: root.querySelector('#music-volume'),
      volumeValue: root.querySelector('#music-volume-value'),
      mute: root.querySelector('#music-mute'),
      playlist: root.querySelector('#music-playlist'),
      trackRows: Array.from(root.querySelectorAll('.music-track')),
      ambients: Array.from(root.querySelectorAll('.ambient-chip'))
    };

    const uiController = new AbortController();
    let uiTimer = null;
    let lastTimerStatus = null;
    let fullscreenOn = Boolean(document.fullscreenElement);

    const wakeUI = (delay) => {
      page.classList.remove('is-ui-idle');
      if (uiTimer) clearTimeout(uiTimer);
      const running = page.classList.contains('is-running');
      const wait = typeof delay === 'number' ? delay : (running ? 2200 : 5000);
      uiTimer = setTimeout(() => page.classList.add('is-ui-idle'), wait);
    };

    // Keep the countdown overlay glued to the visible display area of the
    // scene photo, even as the cover-cropped background changes size.
    const syncLaptopGeometry = () => {
      const screen = LAPTOP_SCREENS[store.state.settings.wallpaper] || null;
      page.classList.toggle('has-laptop-display', Boolean(screen));
      if (!els.laptopDisplay) return;
      if (!screen) return;
      const rect = page.getBoundingClientRect();
      const scale = Math.max(rect.width / 2400, rect.height / 1500);
      const offsetX = (rect.width - 2400 * scale) / 2;
      const offsetY = (rect.height - 1500 * scale) / 2;
      const points = screen.corners.map(([u, v]) => [offsetX + u * 2400 * scale, offsetY + v * 1500 * scale]);
      const left = Math.min(...points.map(([x]) => x));
      const top = Math.min(...points.map(([, y]) => y));
      const width = Math.max(...points.map(([x]) => x)) - left;
      const height = Math.max(...points.map(([, y]) => y)) - top;
      if (!(width > 0) || !(height > 0)) return;
      els.laptopDisplay.style.left = `${left}px`;
      els.laptopDisplay.style.top = `${top}px`;
      els.laptopDisplay.style.width = `${width}px`;
      els.laptopDisplay.style.height = `${height}px`;
      els.laptopDisplay.style.fontSize = `${Math.max(8, height * 0.095)}px`;
      els.laptopDisplay.style.clipPath = `polygon(${points.map(([x, y]) => `${(((x - left) / width) * 100).toFixed(3)}% ${(((y - top) / height) * 100).toFixed(3)}%`).join(', ')})`;
      els.laptopDisplay.dataset.theme = screen.theme;
    };

    const laptopResizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => syncLaptopGeometry())
      : null;
    laptopResizeObserver?.observe(page);
    window.addEventListener('resize', syncLaptopGeometry, { passive: true, signal: uiController.signal });

    const syncFullscreenUI = (on) => {
      fullscreenOn = Boolean(on);
      if (!els.fullscreen) return;
      els.fullscreen.innerHTML = `${icon(fullscreenOn ? 'minimize' : 'maximize', '', 15)} <span>${fullscreenOn ? '退出全屏' : '全屏'}</span>`;
      els.fullscreen.title = fullscreenOn ? '退出全屏' : '全屏';
      els.fullscreen.setAttribute('aria-pressed', String(fullscreenOn));
    };

    const handleBrowserFullscreen = () => syncFullscreenUI(Boolean(document.fullscreenElement));

    const leaveFocus = () => {
      if (fullscreenOn) {
        if (window.lumaDesktop?.toggleFullscreen) window.lumaDesktop.toggleFullscreen();
        else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      }
      ctx.navigate('dashboard');
    };

    let musicOpen = store.state.settings.playerOpen === true;
    const applyMusicOpen = (open, persist = true) => {
      musicOpen = open;
      page.classList.toggle('is-music-open', open);
      if (panel) {
        panel.classList.toggle('is-hidden', !open);
        panel.toggleAttribute('inert', !open);
      }
      if (fab) {
        fab.classList.toggle('is-active', open);
        fab.setAttribute('aria-expanded', String(open));
        fab.setAttribute('aria-label', open ? '收起专注音乐' : '打开专注音乐');
      }
      wakeUI();
      if (persist) {
        store.state.settings.playerOpen = open;
        store.save();
      }
    };

    const syncTimerUI = () => {
      const snap = timer.snapshot();
      if (!snap) return;
      const remaining = snap.remainingSec;
      const duration = snap.durationSec || (snap.mode === 'counter' ? 0 : timer.durationForMode(snap.mode));
      els.digits.textContent = formatTimer(remaining);
      els.statusLabel.textContent = snap.status === 'running' ? MODE_VERB[snap.mode][1] : snap.status === 'paused' ? MODE_VERB[snap.mode][2] : '准备开始';
      els.liveDot?.classList.toggle('is-live', snap.status === 'running');
      els.modeHint.textContent = MODE_HINTS[snap.mode];
      els.modeCaption.textContent = `${TIMER_MODE_LABELS[snap.mode]}模式`;
      let percent = 0;
      if (snap.mode === 'counter') {
        percent = snap.status === 'idle' ? 0 : 100;
        els.elapsed.textContent = '不限时长';
      } else {
        percent = duration > 0 ? Math.max(0, Math.min(100, ((duration - remaining) / duration) * 100)) : 0;
        els.elapsed.textContent = snap.status === 'idle' ? `${formatMinutes(Math.round(duration / 60))}` : `已进行 ${formatMinutes(Math.max(0, Math.round((duration - remaining) / 60)))}`;
      }
      els.progress.style.width = `${percent}%`;
      if (els.laptopTime) {
        const clock = formatTimer(remaining);
        els.laptopTime.textContent = clock;
        els.laptopTime.style.fontSize = `${(3.1 * 5) / Math.max(5, clock.length)}em`;
        els.laptopState.textContent = snap.status === 'running' ? MODE_VERB[snap.mode][1] : snap.status === 'paused' ? MODE_VERB[snap.mode][2] : '准备开始';
        els.laptopTask.textContent = store.state.timer.taskLabel || '自由专注';
        els.laptopProgress.style.width = `${percent}%`;
      }
      els.toggle.innerHTML = `${icon(snap.status === 'running' ? 'pause' : 'play', '', 17)} <span>${snap.status === 'running' ? '暂停' : snap.status === 'paused' ? '继续' : MODE_VERB[snap.mode][0]}</span>`;
      els.toggle.dataset.timerAction = snap.status === 'running' ? 'pause' : snap.status === 'paused' ? 'resume' : 'start';
      els.end.hidden = snap.status === 'idle';
      els.end.innerHTML = `${icon('check', '', 15)} <span>${snap.mode === 'focus' || snap.mode === 'counter' ? '结束并记录' : '结束休息'}</span>`;
      els.taskWrap.classList.toggle('is-disabled', snap.mode === 'short' || snap.mode === 'long');
      els.taskSelect.disabled = snap.mode === 'short' || snap.mode === 'long';
      root.querySelectorAll('[data-focus-mode]').forEach((button) => {
        const active = button.dataset.focusMode === snap.mode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-selected', String(active));
      });
      els.segment.textContent = `今日第 ${todaySessions().length + 1} 段`;

      const running = snap.status === 'running';
      const statusChanged = snap.status !== lastTimerStatus;
      page.classList.toggle('is-running', running);
      lastTimerStatus = snap.status;
      if (statusChanged) {
        // Starting a session clears the centre of the scene: only a brief
        // transition stays visible, then the dock fades away until movement.
        wakeUI(running ? 650 : undefined);
      }
    };

    const syncSoundUI = () => {
      const state = sound.getState();
      const track = TRACKS.find((item) => item.id === state.trackId) || TRACKS[0];
      els.musicProgress.style.width = `${state.duration ? Math.min(100, (state.elapsed / state.duration) * 100) : 0}%`;
      els.musicElapsed.textContent = formatTimer(state.elapsed);
      els.musicDuration.textContent = formatTimer(track.duration);
      els.musicTitle.textContent = track.title;
      els.musicSubtitle.textContent = track.subtitle;
      els.musicPlay.innerHTML = icon(state.playing ? 'pause' : 'play', '', 22);
      els.musicPlay.setAttribute('aria-label', state.playing ? '暂停' : '播放');
      els.musicPlayingLabel.textContent = state.playing ? '正在播放' : '准备播放';
      els.musicCover.style.setProperty('--cover-a', track.palette[0]);
      els.musicCover.style.setProperty('--cover-b', track.palette[1]);
      els.musicCoverIcon.innerHTML = icon(track.icon, '', 22);
      els.volume.value = String(state.volume);
      els.volumeValue.textContent = String(Math.round(state.volume * 100));
      els.mute.innerHTML = icon(state.volume > 0 ? 'volume' : 'volumeX', '', 16);
      els.trackRows.forEach((row) => {
        const active = row.dataset.trackId === state.trackId;
        row.classList.toggle('is-active', active);
        const eq = row.querySelector('.track-eq');
        if (eq) eq.innerHTML = icon(active && state.playing ? 'volume' : 'play', '', 13);
      });
      els.ambients.forEach((button) => {
        button.classList.toggle('is-active', state.ambients.includes(button.dataset.ambient));
      });
    };

    const persistSoundSettings = () => {
      const state = sound.getState();
      store.state.settings.sound = {
        volume: state.volume,
        trackId: state.trackId,
        ambients: state.ambients
      };
      store.save();
    };

    const unsubscribeTimer = timer.subscribe(() => {
      syncTimerUI();
    });
    const unsubscribeSound = sound.subscribe((kind) => {
      if (kind === 'tick') {
        const state = sound.getState();
        els.musicProgress.style.width = `${state.duration ? Math.min(100, (state.elapsed / state.duration) * 100) : 0}%`;
        els.musicElapsed.textContent = formatTimer(state.elapsed);
      } else {
        syncSoundUI();
      }
    });

    const toggleTimer = () => {
      if (!timer) return;
      timer.toggle();
    };

    root.addEventListener('click', async (event) => {
      const windowButton = event.target.closest('[data-focus-window]');
      if (windowButton) {
        const action = windowButton.dataset.focusWindow;
        if (action === 'minimize') window.lumaDesktop?.minimize?.();
        else if (action === 'maximize') window.lumaDesktop?.toggleMaximize?.();
        else if (action === 'close') window.lumaDesktop?.close?.();
        return;
      }
      if (event.target.closest('#focus-back')) {
        leaveFocus();
        return;
      }
      const modeButton = event.target.closest('[data-focus-mode]');
      if (modeButton) {
        const mode = modeButton.dataset.focusMode;
        if (store.state.timer.mode === mode) return;
        if (store.state.timer.status !== 'idle') {
          const ok = await confirmDialog({
            title: '切换计时模式？',
            message: '当前计时会停止，已经走过的时间不会记入专注记录。确定要切换吗？',
            confirmLabel: '切换模式',
            iconName: 'focus'
          });
          if (!ok) return;
        }
        timer.setMode(mode);
        return;
      }
      const actionButton = event.target.closest('#focus-toggle');
      if (actionButton) {
        toggleTimer();
        return;
      }
      const resetButton = event.target.closest('#focus-reset');
      if (resetButton) {
        if (store.state.timer.status !== 'idle') {
          const ok = await confirmDialog({
            title: '重置计时器？',
            message: '当前的计时进度会被清空，已经进行的时间不会记入专注记录。',
            confirmLabel: '重新开始',
            iconName: 'rotate'
          });
          if (!ok) return;
        }
        timer.reset();
        return;
      }
      const endButton = event.target.closest('#focus-end');
      if (endButton) {
        timer.finishAndRecord();
        return;
      }
      if (event.target.closest('#focus-wallpaper-switch')) {
        const list = WALLPAPERS;
        const index = list.findIndex((item) => item.id === store.state.settings.wallpaper);
        const next = list[(index + 1) % list.length];
        store.state.settings.wallpaper = next.id;
        store.save();
        syncLaptopGeometry();
        wakeUI();
        showToast(`专注场景已切换为「${next.name}」`);
        return;
      }
      if (event.target.closest('#focus-fullscreen')) {
        if (window.lumaDesktop?.toggleFullscreen) window.lumaDesktop.toggleFullscreen();
        else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
        return;
      }
      if (event.target.closest('#music-close')) {
        applyMusicOpen(false);
        return;
      }
      if (event.target.closest('#focus-music-fab')) {
        applyMusicOpen(!musicOpen);
        return;
      }
      if (event.target.closest('#music-play')) {
        try {
          await sound.toggle();
          persistSoundSettings();
        } catch (error) {
          showToast(error?.message || '当前环境暂时无法播放音频', { type: 'error' });
        }
        return;
      }
      if (event.target.closest('#music-next')) {
        try { await sound.next(1); persistSoundSettings(); } catch (error) { showToast(error?.message || '无法切换音乐', { type: 'error' }); }
        return;
      }
      if (event.target.closest('#music-prev')) {
        try { await sound.next(-1); persistSoundSettings(); } catch (error) { showToast(error?.message || '无法切换音乐', { type: 'error' }); }
        return;
      }
      const trackRow = event.target.closest('[data-track-id]');
      if (trackRow) {
        try {
          await sound.play(trackRow.dataset.trackId);
          persistSoundSettings();
        } catch (error) {
          showToast(error?.message || '当前环境暂时无法播放音频', { type: 'error' });
        }
        return;
      }
      const ambientButton = event.target.closest('[data-ambient]');
      if (ambientButton) {
        try {
          await sound.toggleAmbient(ambientButton.dataset.ambient);
          persistSoundSettings();
        } catch (error) {
          showToast(error?.message || '当前环境暂时无法播放环境声', { type: 'error' });
        }
        return;
      }
      if (event.target.closest('#music-mute')) {
        const state = sound.getState();
        if (state.volume > 0) {
          sound.setVolume(0);
        } else {
          sound.setVolume(0.72);
        }
        persistSoundSettings();
      }
    });

    els.musicVolume?.addEventListener('input', (event) => {
      sound.setVolume(Number(event.target.value));
    });
    els.musicVolume?.addEventListener('change', () => {
      persistSoundSettings();
    });
    els.taskSelect?.addEventListener('change', () => {
      timer.setTaskLabel(els.taskSelect.value);
    });

    const handleKeydown = (event) => {
      if (event.code !== 'Space') return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
      if (document.querySelector('.modal-layer, .palette-layer')) return;
      if (!document.getElementById('app-shell')?.dataset.page?.includes('focus')) return;
      event.preventDefault();
      timer.toggle();
    };
    document.addEventListener('keydown', handleKeydown);

    const unsubscribeDesktopFullscreen = window.lumaDesktop?.onFullscreen?.((on) => syncFullscreenUI(on)) || null;
    document.addEventListener('fullscreenchange', handleBrowserFullscreen);
    page.addEventListener('pointermove', () => wakeUI(), { passive: true, signal: uiController.signal });
    page.addEventListener('pointerdown', () => wakeUI(), { passive: true, signal: uiController.signal });
    page.addEventListener('wheel', () => wakeUI(), { passive: true, signal: uiController.signal });
    page.addEventListener('focusin', () => wakeUI(), { signal: uiController.signal });
    page.addEventListener('keydown', () => wakeUI(), { passive: true, signal: uiController.signal });

    applyMusicOpen(musicOpen, false);
    syncFullscreenUI(fullscreenOn);
    syncTimerUI();
    syncSoundUI();
    syncLaptopGeometry();
    wakeUI();

    return () => {
      unsubscribeTimer();
      unsubscribeSound();
      if (unsubscribeDesktopFullscreen) unsubscribeDesktopFullscreen();
      document.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('fullscreenchange', handleBrowserFullscreen);
      laptopResizeObserver?.disconnect();
      uiController.abort();
      if (uiTimer) clearTimeout(uiTimer);
    };
  }
};
