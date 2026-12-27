import { store } from '../store.js';
import { icon } from '../icons.js';
import {
  addDays, dateKey, dayStart, daysUntil, escapeHTML, formatDateCN, formatMinutes,
  formatMinutesCompact, formatTimer, greetingForHour, nowISO, relativeTime, stripHTML, truncate, uid
} from '../utils.js';
import { PRIORITIES, WALLPAPERS } from '../seed.js';
import { timer, TIMER_MODE_LABELS } from '../timer.js';

function todayKeyValue() {
  return dateKey();
}

function computeStreak(checkins) {
  let cursor = new Date();
  const today = dateKey(cursor);
  if (!checkins[today]) cursor = addDays(cursor, -1);
  let streak = 0;
  for (let i = 0; i < 3650; i += 1) {
    if (checkins[dateKey(cursor)]) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

function todaySessions(state) {
  const key = todayKeyValue();
  return state.sessions.filter((session) => session.date === key);
}

function weekSeries(state) {
  const today = dayStart();
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = addDays(today, -i);
    const key = dateKey(date);
    const minutes = state.sessions.filter((session) => session.date === key).reduce((total, session) => total + (Number(session.minutes) || 0), 0);
    days.push({ key, date, minutes, count: state.sessions.filter((session) => session.date === key).length });
  }
  return days;
}

function taskProgress(task) {
  if (!task.subtasks?.length) return task.done ? 100 : 0;
  return Math.round((task.subtasks.filter((item) => item.done).length / task.subtasks.length) * 100);
}

function dueLabel(task) {
  if (!task.due) return '未设置截止日';
  const diff = daysUntil(task.due);
  if (diff < 0) return `已逾期 ${Math.abs(diff)} 天`;
  if (diff === 0) return '今天截止';
  if (diff === 1) return '明天截止';
  return `${formatDateCN(task.due, { short: true })} 截止`;
}

export default {
  render() {
    const state = store.state;
    const settings = state.settings;
    const today = new Date();
    const todayKeyStr = todayKeyValue();
    const todaySessionsList = todaySessions(state);
    const todayMinutes = todaySessionsList.reduce((total, session) => total + session.minutes, 0);
    const goal = Math.max(1, settings.dailyGoalMinutes);
    const goalPercent = Math.min(100, Math.round((todayMinutes / goal) * 100));
    const streak = computeStreak(state.checkins);
    const checkedIn = Boolean(state.checkins[todayKeyStr]);
    const completedTasks = state.tasks.filter((task) => task.done).length;
    const taskPercent = state.tasks.length ? Math.round((completedTasks / state.tasks.length) * 100) : 0;
    const openTasks = state.tasks
      .filter((task) => !task.done)
      .sort((a, b) => {
        const pa = PRIORITIES.findIndex((item) => item.id === a.priority);
        const pb = PRIORITIES.findIndex((item) => item.id === b.priority);
        if (pa !== pb) return (pa === -1 ? 9 : pa) - (pb === -1 ? 9 : pb);
        return String(a.due || '9999').localeCompare(String(b.due || '9999'));
      });
    const topTask = openTasks[0] || null;
    const visibleOpenTasks = openTasks.slice(0, 4);
    const recentNotes = [...state.notes].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 4);
    const week = weekSeries(state);
    const weekTotal = week.reduce((total, day) => total + day.minutes, 0);
    const weekMax = Math.max(1, ...week.map((day) => day.minutes));
    const wallpaper = WALLPAPERS.find((item) => item.id === settings.wallpaper) || WALLPAPERS[0];
    const hidden = new Set(settings.hiddenModules || []);
    const notesHidden = hidden.has('notes');
    const tasksHidden = hidden.has('tasks');
    const focusHidden = hidden.has('focus');
    const greeting = greetingForHour(today.getHours());
    const heroSub = todayMinutes <= 0
      ? '新的一天，从一件小事开始。把注意力轻轻放回当下，就已经很好了。'
      : todayMinutes >= goal
        ? `今天已经专注了 ${formatMinutes(todayMinutes)}，目标达成。剩下的时间，可以慢一点。`
        : `今天已经专注了 ${formatMinutes(todayMinutes)}，距离目标还差 ${formatMinutes(goal - todayMinutes)}。按照自己的节奏来。`;

    const heroImage = new URL(wallpaper.src, document.baseURI).href;
    const timerSnapshot = timer.snapshot();
    const timerLabel = TIMER_MODE_LABELS[timerSnapshot?.mode] || '专注';
    const timerValue = timerSnapshot?.mode === 'counter'
      ? formatTimer(timerSnapshot.remainingSec)
      : formatTimer(timerSnapshot?.remainingSec ?? settings.focusMinutes * 60);

    return `
      <div class="page dash-page">
        <section class="dash-hero" style="--hero-image:url('${heroImage}')">
          <div class="dash-hero-veil"></div>
          <div class="dash-hero-inner">
            <div class="hero-copy">
              <div class="hero-date">${formatDateCN(today, { year: true, weekday: true })}</div>
              <h1 class="hero-title">${escapeHTML(greeting)}，${escapeHTML(state.profile.name || '同学')} <span class="hero-spark">✦</span></h1>
              <p class="hero-text">${escapeHTML(heroSub)}</p>
              <div class="hero-actions">
                <button type="button" class="btn hero-btn-primary" data-dash-start>
                  ${icon('play', '', 14)} ${timerSnapshot?.status === 'running' ? '回到专注' : timerSnapshot?.status === 'paused' ? '继续专注' : '开始专注'}
                </button>
                <button type="button" class="btn hero-btn-ghost" data-dash-new-note ${notesHidden ? 'hidden' : ''}>${icon('edit', '', 14)} 新建笔记</button>
                <span class="hero-checkin ${checkedIn ? 'is-done' : ''}">${icon(checkedIn ? 'check' : 'checkin', '', 14)} ${checkedIn ? '今日已签到' : '今天还没有签到'}</span>
              </div>
            </div>
            <div class="hero-side">
              <div class="hero-side-label">今天的重点</div>
              ${topTask
                ? `<div class="hero-task-title">${escapeHTML(topTask.title)}</div>
                   <div class="hero-task-meta">${icon('flag', '', 13)} ${escapeHTML(dueLabel(topTask))}</div>
                   <div class="hero-task-progress">
                     <div class="hero-progress-head"><span>子步骤进度</span><strong>${taskProgress(topTask)}%</strong></div>
                     <div class="progress light"><span style="width:${taskProgress(topTask)}%"></span></div>
                   </div>
                   <button type="button" class="hero-task-link" data-dash-go="tasks"${tasksHidden ? ' disabled' : ''}>查看待办 <span>${icon('arrowRight', '', 13)}</span></button>`
                : `<div class="hero-task-title">${state.tasks.length ? '今天的清单已经清空' : '还没有待办事项'}</div>
                   <div class="hero-task-meta">${icon('leaf', '', 13)} ${state.tasks.length ? '把一小段空白留给自己' : '写下第一件想做的事，让今天有一个起点'}</div>
                   <button type="button" class="hero-task-link" data-dash-go="tasks"${tasksHidden ? ' disabled' : ''}>打开待办 <span>${icon('arrowRight', '', 13)}</span></button>`}
            </div>
          </div>
        </section>

        <section class="dash-stats stagger">
          <article class="card stat-card">
            <div class="stat-icon warm">${icon('flame', '', 19)}</div>
            <div class="stat-copy">
              <div class="stat-label">连续签到</div>
              <div class="stat-value">${streak}<span>天</span></div>
              <div class="stat-sub">${checkedIn ? '今天已稳住节奏' : '今天签到后继续累积'}</div>
            </div>
          </article>
          <article class="card stat-card">
            <div class="stat-icon green">${icon('focus', '', 19)}</div>
            <div class="stat-copy">
              <div class="stat-label">今日专注</div>
              <div class="stat-value">${todayMinutes}<span>分钟</span></div>
              <div class="stat-progress"><div class="progress thin"><span style="width:${goalPercent}%"></span></div><span>${goalPercent}%</span></div>
              <div class="stat-sub">今日 ${todaySessionsList.length} 次 · 目标 ${goal} 分钟</div>
            </div>
          </article>
          <article class="card stat-card">
            <div class="stat-icon blue">${icon('tasks', '', 19)}</div>
            <div class="stat-copy">
              <div class="stat-label">任务完成度</div>
              <div class="stat-value">${taskPercent}<span>%</span></div>
              <div class="stat-progress"><div class="progress thin"><span style="width:${taskPercent}%"></span></div><span>${completedTasks}/${state.tasks.length}</span></div>
              <div class="stat-sub">已完成 ${completedTasks} 项 · 还有 ${openTasks.length} 项待办</div>
            </div>
          </article>
          <article class="card stat-card">
            <div class="stat-icon plum">${icon('notes', '', 19)}</div>
            <div class="stat-copy">
              <div class="stat-label">知识笔记</div>
              <div class="stat-value">${state.notes.length}<span>篇</span></div>
              <div class="stat-sub">${state.notes.some((note) => note.updatedAt.slice(0, 10) === todayKeyStr) ? '今天有新的记录' : '每一条记录都在慢慢积累'}</div>
            </div>
          </article>
        </section>

        <section class="dash-main-grid">
          <article class="card dash-tasks-card">
            <div class="section-head">
              <div>
                <h2 class="section-title">${icon('tasks', '', 18)} 待办清单速览</h2>
                <p class="section-sub">从最重要的一件开始，完成后给自己一点肯定。</p>
              </div>
              <button type="button" class="link-btn" data-dash-go="tasks">全部待办 ${icon('arrowRight', '', 13)}</button>
            </div>
            ${visibleOpenTasks.length
              ? `<div class="dash-task-list">
                  ${visibleOpenTasks.map((task) => {
                    const progress = taskProgress(task);
                    const priority = PRIORITIES.find((item) => item.id === task.priority) || PRIORITIES[1];
                    const due = task.due ? daysUntil(task.due) : null;
                    const overdue = due != null && due < 0;
                    return `<div class="dash-task-row">
                      <button type="button" class="dash-task-check" data-dash-task-toggle="${escapeHTML(task.id)}" aria-label="完成任务 ${escapeHTML(task.title)}" title="标记为已完成">${icon('checkbox', '', 19)}</button>
                      <div class="dash-task-main">
                        <div class="dash-task-title-row">
                          <span class="dash-task-title truncate">${escapeHTML(task.title)}</span>
                          <span class="chip neutral">${escapeHTML(task.category || '其他')}</span>
                        </div>
                        <div class="dash-task-meta-row">
                          <span class="priority-dot" style="background:${priority.color}"></span>
                          <span>${escapeHTML(priority.short)}优先级</span>
                          <span class="meta-sep">·</span>
                          <span class="${overdue ? 'overdue-text' : ''}">${escapeHTML(dueLabel(task))}</span>
                          <span class="meta-sep">·</span>
                          <span>${progress}%</span>
                        </div>
                        <div class="progress thin dash-task-progress"><span style="width:${progress}%"></span></div>
                      </div>
                    </div>`;
                  }).join('')}
                </div>`
              : `<div class="empty-state"><div class="empty-icon">${icon('leaf', '', 22)}</div><div class="empty-title">${state.tasks.length ? '清单已经清空' : '还没有待办'}</div><div class="empty-text">${state.tasks.length ? '今天辛苦了，去给自己倒杯水，或者早点休息吧。' : '点击「全部待办」写下第一件小事，它会在这里与你见面。'}</div></div>`}
          </article>

          <div class="dash-side-stack">
            <article class="card dash-timer-card">
              <div class="dash-timer-top">
                <div>
                  <div class="eyebrow">Fast focus</div>
                  <h2 class="dash-timer-title">给现在留一段安静</h2>
                </div>
                <div class="dash-timer-orb">${icon('focus', '', 20)}</div>
              </div>
              <div class="dash-timer-readout">
                <span class="dash-timer-label">${escapeHTML(timerLabel)}${timerSnapshot?.status === 'running' ? '中' : timerSnapshot?.status === 'paused' ? '已暂停' : ''}</span>
                <strong>${timerValue}</strong>
                <span class="dash-timer-task">${escapeHTML(timerSnapshot?.taskLabel || '自由专注')}</span>
              </div>
              <div class="progress light thin"><span style="width:${timerSnapshot?.status === 'running' ? Math.max(3, Math.min(100, (1 - (timerSnapshot.remainingSec / Math.max(1, timerSnapshot.durationSec || 1))) * 100)) : 0}%"></span></div>
              <div class="dash-timer-actions">
                <button type="button" class="btn dash-timer-btn" data-dash-start>${icon(timerSnapshot?.status === 'running' ? 'arrowRight' : 'play', '', 14)} ${timerSnapshot?.status === 'running' ? '回到专注' : timerSnapshot?.status === 'paused' ? '继续专注' : '开始专注'}</button>
                <button type="button" class="icon-btn" data-dash-go="focus" aria-label="打开专注空间" title="打开专注空间"${focusHidden ? ' disabled' : ''}>${icon('arrowRight', '', 16)}</button>
              </div>
            </article>

            <article class="card dash-week-card">
              <div class="section-head">
                <div>
                  <h2 class="section-title">这周的学习节奏</h2>
                  <p class="section-sub">共 ${formatMinutes(weekTotal)} · 每天一点点</p>
                </div>
                <span class="chip">7 天</span>
              </div>
              <div class="week-chart" role="img" aria-label="最近七天专注时长柱状图">
                ${week.map((day) => {
                  const height = Math.max(5, Math.round((day.minutes / weekMax) * 100));
                  const isToday = day.key === todayKeyStr;
                  return `<div class="week-bar-wrap" title="${formatDateCN(day.date, { short: true })} · ${formatMinutes(day.minutes)}">
                    <span class="week-value">${day.minutes ? formatMinutesCompact(day.minutes) : ''}</span>
                    <div class="week-bar-track"><div class="week-bar ${isToday ? 'is-today' : ''} ${day.minutes === 0 ? 'is-empty' : ''}" style="height:${height}%"></div></div>
                    <span class="week-day ${isToday ? 'is-today' : ''}">${isToday ? '今' : ['日', '一', '二', '三', '四', '五', '六'][day.date.getDay()]}</span>
                  </div>`;
                }).join('')}
              </div>
              <div class="week-foot">
                <div>${icon('flame', '', 14)} 最长连续 ${streak} 天</div>
                <div>本周 ${formatMinutesCompact(weekTotal)}</div>
              </div>
            </article>
          </div>
        </section>

        <section class="dash-bottom-grid">
          <article class="card dash-notes-card">
            <div class="section-head">
              <div>
                <h2 class="section-title">${icon('notes', '', 18)} 最近笔记</h2>
                <p class="section-sub">读过的、想过的，都在这里慢慢落下来。</p>
              </div>
              <button type="button" class="link-btn" data-dash-go="notes">进入笔记 ${icon('arrowRight', '', 13)}</button>
            </div>
            <div class="dash-note-list">
              ${recentNotes.map((note) => `<button type="button" class="dash-note-row" data-dash-note="${escapeHTML(note.id)}">
                <span class="dash-note-icon">${icon('notes', '', 17)}</span>
                <span class="dash-note-copy">
                  <span class="dash-note-title">${escapeHTML(note.title)}</span>
                  <span class="dash-note-preview">${escapeHTML(truncate(stripHTML(note.html), 48))}</span>
                </span>
                <span class="dash-note-meta"><span class="chip neutral">${escapeHTML(note.folder || '未分类')}</span><span class="faint">${escapeHTML(relativeTime(note.updatedAt))}</span></span>
              </button>`).join('')}
            </div>
          </article>
          <div class="dash-quick-grid">
            <button type="button" class="card dash-quick-card" data-dash-go="mindmap"${hidden.has('mindmap') ? ' hidden' : ''}>
              <span class="dash-quick-icon">${icon('mindmap', '', 22)}</span>
              <span class="dash-quick-copy"><strong>思维导图</strong><span>${state.maps.length} 张导图 · 把想法连起来</span></span>
              <span class="dash-quick-arrow">${icon('arrowRight', '', 16)}</span>
            </button>
            <button type="button" class="card dash-quick-card" data-dash-go="flowchart"${hidden.has('flowchart') ? ' hidden' : ''}>
              <span class="dash-quick-icon">${icon('flowchart', '', 22)}</span>
              <span class="dash-quick-copy"><strong>流程图</strong><span>${state.flows.length} 张流程图 · 把流程画清楚</span></span>
              <span class="dash-quick-arrow">${icon('arrowRight', '', 16)}</span>
            </button>
            <button type="button" class="card dash-quick-card" data-dash-go="flashcards"${hidden.has('flashcards') ? ' hidden' : ''}>
              <span class="dash-quick-icon">${icon('flashcards', '', 22)}</span>
              <span class="dash-quick-copy"><strong>每日闪卡</strong><span>${state.decks.reduce((total, deck) => total + deck.cards.length, 0)} 张卡片 · 间隔重复</span></span>
              <span class="dash-quick-arrow">${icon('arrowRight', '', 16)}</span>
            </button>
          </div>
        </section>
      </div>
    `;
  },

  mount(root, ctx) {
    const unsubscribeTimer = timer.subscribe((kind) => {
      if (kind === 'tick' || kind === 'start' || kind === 'pause' || kind === 'resume' || kind === 'reset' || kind === 'complete' || kind === 'manual-end' || kind === 'mode') {
        const snapshot = timer.snapshot();
        const valueEl = root.querySelector('.dash-timer-readout strong');
        const labelEl = root.querySelector('.dash-timer-label');
        const progressEl = root.querySelector('.dash-timer-card .progress span');
        const buttons = root.querySelectorAll('[data-dash-start]');
        if (valueEl && snapshot) {
          valueEl.textContent = snapshot.mode === 'counter' ? formatTimer(snapshot.remainingSec) : formatTimer(snapshot.remainingSec);
        }
        if (labelEl && snapshot) {
          labelEl.textContent = `${TIMER_MODE_LABELS[snapshot.mode] || '专注'}${snapshot.status === 'running' ? '中' : snapshot.status === 'paused' ? '已暂停' : ''}`;
        }
        if (progressEl && snapshot) {
          const percent = snapshot.status === 'running' ? Math.max(3, Math.min(100, (1 - (snapshot.remainingSec / Math.max(1, snapshot.durationSec || 1))) * 100)) : 0;
          progressEl.style.width = `${percent}%`;
        }
        buttons.forEach((button) => {
          if (snapshot?.status === 'running') button.innerHTML = `${icon('arrowRight', '', 14)} 回到专注`;
          else if (snapshot?.status === 'paused') button.innerHTML = `${icon('play', '', 14)} 继续专注`;
          else button.innerHTML = `${icon('play', '', 14)} 开始专注`;
        });
      }
    });

    const quickStart = () => {
      const t = store.state.timer;
      if (t.status === 'running') {
        ctx.navigate('focus');
        return;
      }
      if (t.status === 'paused' && t.mode === 'focus') {
        timer.resume();
        ctx.navigate('focus');
        return;
      }
      if (t.mode !== 'focus') timer.setMode('focus');
      if (store.state.timer.status === 'idle') timer.start();
      ctx.navigate('focus');
    };

    root.addEventListener('click', (event) => {
      const startButton = event.target.closest('[data-dash-start]');
      if (startButton) {
        quickStart();
        return;
      }
      const goButton = event.target.closest('[data-dash-go]');
      if (goButton) {
        if (goButton.disabled) return;
        ctx.navigate(goButton.dataset.dashGo);
        return;
      }
      const newNoteButton = event.target.closest('[data-dash-new-note]');
      if (newNoteButton) {
        const now = new Date();
        const note = {
          id: uid('note'),
          folder: '未分类',
          title: '未命名笔记',
          tags: [],
          favorite: false,
          createdAt: nowISO(now),
          updatedAt: nowISO(now),
          html: '<p>从这里开始写下今天的想法…</p>'
        };
        store.state.notes.unshift(note);
        store.state.ui.openNoteId = note.id;
        store.state.ui.notesFolder = '全部';
        store.save();
        ctx.navigate('notes');
        return;
      }
      const taskToggle = event.target.closest('[data-dash-task-toggle]');
      if (taskToggle) {
        const task = store.state.tasks.find((item) => item.id === taskToggle.dataset.dashTaskToggle);
        if (!task) return;
        task.done = !task.done;
        task.completedAt = task.done ? nowISO() : null;
        if (task.done) {
          task.subtasks = (task.subtasks || []).map((sub) => ({ ...sub, done: true }));
        }
        store.save();
        ctx.navigate('dashboard');
        return;
      }
      const noteButton = event.target.closest('[data-dash-note]');
      if (noteButton) {
        const note = store.state.notes.find((item) => item.id === noteButton.dataset.dashNote);
        if (!note) return;
        store.state.ui.openNoteId = note.id;
        store.state.ui.notesFolder = '全部';
        store.save();
        ctx.navigate('notes');
      }
    });

    return () => {
      unsubscribeTimer();
    };
  }
};
