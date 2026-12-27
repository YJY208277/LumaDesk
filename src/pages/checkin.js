import { store } from '../store.js';
import { icon } from '../icons.js';
import { MOODS } from '../seed.js';
import {
  addDays, dateKey, dayStart, escapeHTML, formatDateCN, formatMinutes, formatMonthLabel,
  monthMatrix, nowISO, truncate, weekdayCN
} from '../utils.js';
import { openModal, showToast } from '../ui.js';

let monthOffset = 0;
const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const LEVELS = [
  { min: 1, label: '1-30 分钟' },
  { min: 31, label: '31-60 分钟' },
  { min: 61, label: '61-120 分钟' },
  { min: 121, label: '120 分钟以上' }
];

function todayKey() {
  return dateKey();
}

function computeStreak(checkins, includeToday) {
  const today = new Date();
  const key = dateKey(today);
  let cursor = today;
  if (!includeToday && !checkins[key]) cursor = addDays(cursor, -1);
  let streak = 0;
  for (let i = 0; i < 3650; i += 1) {
    if (checkins[dateKey(cursor)]) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else break;
  }
  return streak;
}

function computeLongestStreak(checkins) {
  const keys = Object.keys(checkins).sort();
  if (!keys.length) return 0;
  let longest = 1;
  let current = 1;
  for (let i = 1; i < keys.length; i += 1) {
    const prev = new Date(keys[i - 1]);
    const next = new Date(keys[i]);
    const diff = Math.round((next.getTime() - prev.getTime()) / 86400000);
    current = diff === 1 ? current + 1 : 1;
    longest = Math.max(longest, current);
  }
  return longest;
}

function moodOf(id) {
  return MOODS.find((item) => item.id === id) || MOODS[0];
}

function heatLevel(minutes) {
  if (minutes <= 0) return 0;
  if (minutes <= 30) return 1;
  if (minutes <= 60) return 2;
  if (minutes <= 120) return 3;
  return 4;
}

function buildHeatCells() {
  const state = store.state;
  const byDate = new Map();
  state.sessions.forEach((session) => {
    byDate.set(session.date, (byDate.get(session.date) || 0) + session.minutes);
  });
  const today = dayStart();
  const end = today;
  const start = addDays(today, -364);
  const mondayOffset = (start.getDay() + 6) % 7;
  const gridStart = addDays(start, -mondayOffset);
  const cells = [];
  for (let cursor = new Date(gridStart); cursor <= end; cursor = addDays(cursor, 1)) {
    const key = dateKey(cursor);
    const minutes = byDate.get(key) || 0;
    cells.push({ key, date: new Date(cursor), minutes, level: heatLevel(minutes), inRange: cursor >= start });
  }
  return { cells, start, end };
}

function checkinPreview(checkin) {
  if (!checkin) return '那天没有签到记录。';
  const mood = moodOf(checkin.mood);
  return `${mood.emoji} ${mood.label} — ${checkin.note || '这一天只是安静地打了个卡。'}`;
}

export default {
  render() {
    const state = store.state;
    const key = todayKey();
    const todayCheckin = state.checkins[key];
    const streak = computeStreak(state.checkins, Boolean(todayCheckin));
    const longest = computeLongestStreak(state.checkins);
    const total = Object.keys(state.checkins).length;
    const currentMood = todayCheckin?.mood || 'calm';
    const now = new Date();
    const viewDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const matrix = monthMatrix(viewDate.getFullYear(), viewDate.getMonth());
    const { cells } = buildHeatCells();
    const recent = Object.entries(state.checkins)
      .sort((a, b) => new Date(b[1].ts || b[0]).getTime() - new Date(a[1].ts || a[0]).getTime())
      .slice(0, 5);
    const todaySessions = state.sessions.filter((session) => session.date === key);
    const todayMinutes = todaySessions.reduce((totalMinutes, session) => totalMinutes + session.minutes, 0);

    return `
      <div class="page checkin-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('checkin', '', 14)} Daily check-in</div>
            <h1 class="page-title">每天来坐一会儿，坚持会自己长出形状</h1>
            <p class="page-sub">不必每一天都完美。花一分钟记录此刻的状态，让小小的连续，变成看得见的积累。</p>
          </div>
          <div class="page-head-actions">
            <span class="chip ${todayCheckin ? 'green' : ''}">${icon(todayCheckin ? 'check' : 'calendar', '', 14)} ${todayCheckin ? '今日已签到' : '今天还没有签到'}</span>
          </div>
        </div>

        <section class="checkin-stats">
          <article class="card checkin-stat-card">
            <span class="checkin-stat-icon amber">${icon('flame', '', 20)}</span>
            <div><div class="checkin-stat-label">当前连续</div><div class="checkin-stat-value">${streak}<span>天</span></div><div class="checkin-stat-sub">${todayCheckin ? '今日已稳稳接上' : '今天签到后继续累积'}</div></div>
          </article>
          <article class="card checkin-stat-card">
            <span class="checkin-stat-icon blue">${icon('trending', '', 20)}</span>
            <div><div class="checkin-stat-label">最长连续</div><div class="checkin-stat-value">${longest}<span>天</span></div><div class="checkin-stat-sub">你曾经走过的最远一段</div></div>
          </article>
          <article class="card checkin-stat-card">
            <span class="checkin-stat-icon green">${icon('checkin', '', 20)}</span>
            <div><div class="checkin-stat-label">累计签到</div><div class="checkin-stat-value">${total}<span>天</span></div><div class="checkin-stat-sub">每一次出现都算数</div></div>
          </article>
          <article class="card checkin-stat-card">
            <span class="checkin-stat-icon plum">${icon('focus', '', 20)}</span>
            <div><div class="checkin-stat-label">今日专注</div><div class="checkin-stat-value">${todayMinutes}<span>分钟</span></div><div class="checkin-stat-sub">${todaySessions.length} 段专注</div></div>
          </article>
        </section>

        <section class="checkin-main-grid">
          <article class="card checkin-today-card">
            <div class="section-head">
              <div>
                <h2 class="section-title">${icon(todayCheckin ? 'check' : 'checkin', '', 18)} ${todayCheckin ? '更新今天的记录' : '今天，你感觉怎么样？'}</h2>
                <p class="section-sub">选一个最接近此刻的状态，再写一句话给自己。</p>
              </div>
              <span class="today-date">${formatDateCN(new Date(), { year: true, weekday: true })}</span>
            </div>
            <div class="mood-picker" role="radiogroup" aria-label="今日心情">
              ${MOODS.map((mood) => `<button type="button" class="mood-option${mood.id === currentMood ? ' is-active' : ''}" data-mood="${mood.id}" role="radio" aria-checked="${mood.id === currentMood}">
                <span class="mood-emoji">${mood.emoji}</span>
                <span class="mood-label">${mood.label}</span>
              </button>`).join('')}
            </div>
            <label class="checkin-note-field" for="checkin-note">
              <span>一句话记录今天 <span class="field-hint">选填</span></span>
              <textarea class="textarea" id="checkin-note" rows="5" placeholder="今天完成了什么？有什么想记住的？也可以只留一个词。">${escapeHTML(todayCheckin?.note || '')}</textarea>
            </label>
            <div class="checkin-today-foot">
              <span class="checkin-foot-hint">${icon('info', '', 14)} 签到只保存在这台设备，不会上传到云端。</span>
              <button type="button" class="btn primary" id="checkin-save">${icon('check', '', 15)} ${todayCheckin ? '更新今日签到' : '保存今日签到'}</button>
            </div>
          </article>

          <article class="card checkin-calendar-card">
            <div class="calendar-head">
              <div>
                <div class="eyebrow">Calendar</div>
                <h2 class="section-title" style="margin-top:4px">${formatMonthLabel(viewDate.getFullYear(), viewDate.getMonth())}</h2>
              </div>
              <div class="calendar-nav">
                <button type="button" class="icon-btn sm padded" id="checkin-prev-month" aria-label="上个月">${icon('chevronLeft', '', 15)}</button>
                <button type="button" class="btn xs subtle" id="checkin-this-month">回到本月</button>
                <button type="button" class="icon-btn sm padded" id="checkin-next-month" aria-label="下个月">${icon('chevronRight', '', 15)}</button>
              </div>
            </div>
            <div class="calendar-weekdays">${WEEK_LABELS.map((label) => `<span>${label}</span>`).join('')}</div>
            <div class="calendar-grid">
              ${matrix.map((item) => {
                const checkin = state.checkins[item.key];
                const mood = checkin ? moodOf(checkin.mood) : null;
                return `<button type="button" class="calendar-day${item.inMonth ? '' : ' is-other'}${item.isToday ? ' is-today' : ''}${checkin ? ' has-checkin' : ''}" data-calendar-day="${item.key}" title="${formatDateCN(item.date, { weekday: true })}${checkin ? ` · ${mood.label}` : ''}">
                  <span class="calendar-day-num">${item.day}</span>
                  ${checkin ? `<span class="calendar-mood" title="${mood.label}">${mood.emoji}</span>` : item.isToday ? `<span class="calendar-today-dot"></span>` : ''}
                </button>`;
              }).join('')}
            </div>
            <div class="calendar-foot">
              <span class="calendar-dot-legend"><span class="legend-emoji">😌</span> 已签到的日子</span>
              <span class="calendar-dot-legend"><span class="legend-today"></span> 今天</span>
            </div>
          </article>
        </section>

        <section class="card checkin-heat-card">
          <div class="section-head">
            <div>
              <h2 class="section-title">${icon('flame', '', 18)} 最近一年的学习节奏</h2>
              <p class="section-sub">每一格，是一天里认真坐下来的时间。</p>
            </div>
            <div class="heat-legend"><span>少</span>${[0, 1, 2, 3, 4].map((level) => `<i class="heat-cell level-${level}"></i>`).join('')}<span>多</span></div>
          </div>
          <div class="heatmap-wrap">
            <div class="heatmap-weekdays">${WEEK_LABELS.map((label) => `<span>${label}</span>`).join('')}</div>
            <div class="heatmap" role="img" aria-label="最近一年的每日专注热力图">
              ${cells.map((cell) => `<span class="heat-cell level-${cell.level}${cell.inRange ? '' : ' is-out'}" title="${formatDateCN(cell.date)} · ${formatMinutes(cell.minutes)}"></span>`).join('')}
            </div>
          </div>
          <div class="heat-foot">
            <span><strong>${cells.filter((cell) => cell.level > 0).length}</strong> 天有过专注记录</span>
            <span><strong>${formatMinutes(cells.reduce((sum, cell) => sum + cell.minutes, 0))}</strong> 累计专注</span>
            <span class="heat-legend-note">颜色越深，表示当天专注时间越长</span>
          </div>
        </section>

        <section class="card checkin-recent-card">
          <div class="section-head">
            <div>
              <h2 class="section-title">${icon('quote', '', 18)} 最近的签到心情</h2>
              <p class="section-sub">回头看看，那些普通的日子也有自己的纹理。</p>
            </div>
          </div>
          ${recent.length
            ? `<div class="recent-checkin-list">${recent.map(([date, checkin]) => {
                const mood = moodOf(checkin.mood);
                return `<div class="recent-checkin-row">
                  <span class="recent-mood">${mood.emoji}</span>
                  <div class="recent-checkin-copy">
                    <div class="recent-checkin-head"><strong>${formatDateCN(date, { year: true })}</strong><span class="chip neutral">${escapeHTML(mood.label)}</span><span class="faint">${escapeHTML(weekdayCN(date))}</span></div>
                    <p>${escapeHTML(checkin.note || '这一天只是安静地打了个卡。')}</p>
                  </div>
                </div>`;
              }).join('')}</div>`
            : `<div class="empty-state"><div class="empty-icon">${icon('checkin', '', 22)}</div><div class="empty-title">还没有签到记录</div><div class="empty-text">完成第一次签到后，这里会留下你的第一行心情。</div></div>`}
        </section>
      </div>
    `;
  },

  mount(root, ctx) {
    const noteInput = root.querySelector('#checkin-note');
    let selectedMood = store.state.checkins[todayKey()]?.mood || 'calm';

    root.addEventListener('click', (event) => {
      const moodButton = event.target.closest('[data-mood]');
      if (moodButton) {
        selectedMood = moodButton.dataset.mood;
        root.querySelectorAll('[data-mood]').forEach((button) => {
          const active = button.dataset.mood === selectedMood;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-checked', String(active));
        });
        return;
      }
      if (event.target.closest('#checkin-save')) {
        const note = String(noteInput?.value || '').trim();
        const key = todayKey();
        store.state.checkins[key] = {
          mood: selectedMood,
          note,
          ts: nowISO()
        };
        store.save();
        monthOffset = 0;
        showToast('今日签到已保存，愿今天有一个温柔的收尾');
        ctx.navigate('checkin');
        return;
      }
      if (event.target.closest('#checkin-prev-month')) {
        monthOffset -= 1;
        ctx.navigate('checkin');
        return;
      }
      if (event.target.closest('#checkin-next-month')) {
        monthOffset += 1;
        ctx.navigate('checkin');
        return;
      }
      if (event.target.closest('#checkin-this-month')) {
        monthOffset = 0;
        ctx.navigate('checkin');
        return;
      }
      const dayButton = event.target.closest('[data-calendar-day]');
      if (dayButton) {
        const key = dayButton.dataset.calendarDay;
        const checkin = store.state.checkins[key];
        if (!checkin) {
          if (key === todayKey()) noteInput?.focus();
          else showToast('那天还没有签到记录', { type: 'info' });
          return;
        }
        const mood = moodOf(checkin.mood);
        openModal({
          title: formatDateCN(key, { year: true, weekday: true }),
          subtitle: '那一天的签到心情',
          iconName: 'checkin',
          content: `<div class="checkin-detail">
            <div class="checkin-detail-mood"><span>${mood.emoji}</span><strong>${escapeHTML(mood.label)}</strong></div>
            <p class="checkin-detail-note">${escapeHTML(checkin.note || '这一天只是安静地打了个卡。')}</p>
          </div>`,
          footer: '<button type="button" class="btn primary" data-close-checkin-detail>知道了</button>',
          onMount(handle) {
            handle.footer.querySelector('[data-close-checkin-detail]')?.addEventListener('click', () => handle.close());
          }
        });
      }
    });
  }
};
