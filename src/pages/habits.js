import { store } from '../store.js';
import { icon } from '../icons.js';
import { addDays, dateKey, escapeHTML, formatDateCN, nowISO, uid, weekdayShort } from '../utils.js';
import { confirmDialog, openModal, showToast } from '../ui.js';

const HABIT_COLORS = ['#d7a158', '#6f9076', '#6c86a2', '#c07c64', '#9a7189', '#7b8f81'];
const HABIT_EMOJIS = ['☀️', '📖', '🔤', '🏃', '🧘', '💧', '✍️', '🌙'];

function todayKey() {
  return dateKey();
}

function habitDone(habit, key) {
  return Boolean(habit.records?.[key]);
}

function habitStreak(habit) {
  const today = new Date();
  let cursor = new Date(today);
  if (!habitDone(habit, dateKey(cursor))) cursor = addDays(cursor, -1);
  let count = 0;
  for (let i = 0; i < 3650; i += 1) {
    if (habitDone(habit, dateKey(cursor))) {
      count += 1;
      cursor = addDays(cursor, -1);
    } else break;
  }
  return count;
}

function recentDays(count = 7) {
  const today = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(today, -(count - 1 - index));
    return { key: dateKey(date), date, label: weekdayShort(date), isToday: index === count - 1 };
  });
}

function waterCount() {
  return Number(store.state.habits.water?.[todayKey()] || 0);
}

function cupMarkup(index, goal, count) {
  return `<button type="button" class="water-cup${index < count ? ' is-filled' : ''}" data-water-set="${index + 1}" title="第 ${index + 1} 杯 · ${index < count ? '已喝' : '未喝'}" aria-label="设置今日饮水为 ${index + 1} 杯" aria-pressed="${index < count}">
    <span class="water-cup-glass"></span>
    <span class="water-cup-num">${index + 1}</span>
  </button>`;
}

function habitModal(ctx, existing = null) {
  const isNew = !existing;
  const habit = existing || {
    id: uid('habit'),
    name: '',
    emoji: HABIT_EMOJIS[store.state.habits.items.length % HABIT_EMOJIS.length],
    color: HABIT_COLORS[store.state.habits.items.length % HABIT_COLORS.length],
    records: {},
    createdAt: nowISO()
  };
  openModal({
    title: isNew ? '添加习惯' : '编辑习惯',
    subtitle: '选一件每天都能做到的小事，慢慢把它变成日常。',
    iconName: 'habits',
    size: 'sm',
    content: `
      <div class="form-stack">
        <div class="field"><label for="habit-name">习惯名称</label><input class="input" id="habit-name" type="text" maxlength="24" value="${escapeHTML(habit.name)}" placeholder="例如：早起 / 阅读 30 分钟"></div>
        <div class="field"><label for="habit-emoji">图标</label>
          <div class="habit-emoji-row">
            <input class="input habit-emoji-input" id="habit-emoji" type="text" maxlength="4" value="${escapeHTML(habit.emoji)}" aria-label="习惯图标">
            ${HABIT_EMOJIS.map((emoji) => `<button type="button" class="habit-emoji-choice${habit.emoji === emoji ? ' is-active' : ''}" data-choose-emoji="${emoji}">${emoji}</button>`).join('')}
          </div>
        </div>
        <div class="field"><label for="habit-color">颜色</label><input class="input habit-color-input" id="habit-color" type="color" value="${escapeHTML(habit.color || HABIT_COLORS[0])}"></div>
      </div>`,
    footer: `<button type="button" class="btn" data-habit-cancel>取消</button><button type="button" class="btn primary" data-habit-save>${isNew ? '添加习惯' : '保存修改'}</button>`,
    onMount(handle) {
      const nameInput = handle.body.querySelector('#habit-name');
      const emojiInput = handle.body.querySelector('#habit-emoji');
      const colorInput = handle.body.querySelector('#habit-color');
      handle.body.querySelectorAll('[data-choose-emoji]').forEach((button) => button.addEventListener('click', () => {
        emojiInput.value = button.dataset.chooseEmoji;
        handle.body.querySelectorAll('.habit-emoji-choice').forEach((item) => item.classList.toggle('is-active', item === button));
      }));
      const save = () => {
        const name = String(nameInput?.value || '').trim();
        if (!name) {
          showToast('先给这个习惯起个名字', { type: 'warn' });
          nameInput?.focus();
          return;
        }
        habit.name = name;
        habit.emoji = String(emojiInput?.value || '✨').trim().slice(0, 2) || '✨';
        habit.color = colorInput?.value || HABIT_COLORS[0];
        if (isNew) store.state.habits.items.push(habit);
        store.save();
        handle.close();
        showToast(isNew ? '新习惯已加入' : '习惯已更新');
        ctx.navigate('habits');
      };
      handle.footer.querySelector('[data-habit-cancel]')?.addEventListener('click', () => handle.close());
      handle.footer.querySelector('[data-habit-save]')?.addEventListener('click', save);
      nameInput?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          save();
        }
      });
    }
  });
}

export default {
  render() {
    const habits = store.state.habits;
    const items = habits.items || [];
    const week = recentDays(7);
    const count = waterCount();
    const goal = Number(habits.waterGoal) || 8;
    const doneToday = items.filter((habit) => habitDone(habit, todayKey())).length;
    const maxStreak = items.reduce((best, habit) => Math.max(best, habitStreak(habit)), 0);
    const weekWater = week.map((day) => ({
      ...day,
      count: Number(habits.water?.[day.key] || 0)
    }));
    const maxWeekWater = Math.max(goal, ...weekWater.map((day) => day.count), 1);

    return `
      <div class="page habits-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('habits', '', 14)} Daily rituals</div>
            <h1 class="page-title">把想成为的样子，放进每一天</h1>
            <p class="page-sub">真正改变生活的，往往不是惊天动地的大事，而是一些每天都愿意重复的小动作。</p>
          </div>
          <div class="page-head-actions">
            <button type="button" class="btn primary" data-habit-new>${icon('plus', '', 15)} 添加习惯</button>
          </div>
        </div>

        <section class="habit-stats">
          <article class="card habit-stat-card"><span class="habit-stat-icon green">${icon('check', '', 19)}</span><div><span>今日习惯</span><strong>${doneToday}<em>${items.length ? ` / ${items.length}` : ''}</em></strong></div></article>
          <article class="card habit-stat-card"><span class="habit-stat-icon amber">${icon('flame', '', 19)}</span><div><span>最长连续</span><strong>${maxStreak}<em> 天</em></strong></div></article>
          <article class="card habit-stat-card"><span class="habit-stat-icon blue">${icon('waves', '', 19)}</span><div><span>今日饮水</span><strong>${count}<em> / ${goal} 杯</em></strong></div></article>
        </section>

        <div class="habits-workspace">
          <section class="card habits-list-card">
            <div class="section-head">
              <div>
                <h2 class="section-title">${icon('habits', '', 18)} 今天的习惯</h2>
                <p class="section-sub">不用全部做到。完成一件，就为自己亮起一颗小灯。</p>
              </div>
              <span class="chip neutral">${icon('calendar', '', 14)} ${formatDateCN(new Date(), { weekday: true })}</span>
            </div>
            ${items.length
              ? `<div class="habit-list">
                  ${items.map((habit) => {
                    const done = habitDone(habit, todayKey());
                    const streak = habitStreak(habit);
                    return `<div class="habit-row${done ? ' is-done' : ''}">
                      <button type="button" class="habit-check${done ? ' is-done' : ''}" data-habit-toggle="${escapeHTML(habit.id)}" aria-label="${done ? '取消完成' : '标记完成'} ${escapeHTML(habit.name)}" aria-pressed="${done}">${icon(done ? 'check' : 'circle', '', 19)}</button>
                      <span class="habit-emoji" style="background:${escapeHTML(habit.color)}1f; color:${escapeHTML(habit.color)}">${escapeHTML(habit.emoji || '✨')}</span>
                      <div class="habit-copy">
                        <div class="habit-name-row"><strong>${escapeHTML(habit.name)}</strong>${streak ? `<span class="habit-streak">${icon('flame', '', 12)} ${streak} 天</span>` : ''}</div>
                        <div class="habit-dots" aria-label="最近七天">
                          ${week.map((day) => `<span class="habit-dot${habitDone(habit, day.key) ? ' is-done' : ''}${day.isToday ? ' is-today' : ''}" style="${habitDone(habit, day.key) ? `background:${habit.color}; border-color:${habit.color}` : ''}" title="${formatDateCN(day.date, { weekday: true })} · ${habitDone(habit, day.key) ? '已完成' : '未完成'}"></span>`).join('')}
                        </div>
                      </div>
                      <div class="habit-row-actions">
                        <button type="button" class="icon-btn sm" data-habit-edit="${escapeHTML(habit.id)}" title="编辑习惯" aria-label="编辑习惯">${icon('edit', '', 14)}</button>
                        <button type="button" class="icon-btn sm danger" data-habit-delete="${escapeHTML(habit.id)}" title="删除习惯" aria-label="删除习惯">${icon('trash', '', 14)}</button>
                      </div>
                    </div>`;
                  }).join('')}
                </div>`
              : `<div class="empty-state"><div class="empty-icon">${icon('habits', '', 24)}</div><div class="empty-title">还没有习惯</div><div class="empty-text">从一件很小、很容易开始的事做起。</div><button type="button" class="btn sm primary" data-habit-new>${icon('plus', '', 14)} 添加第一个习惯</button></div>`}
            <div class="habit-foot-note">${icon('leaf', '', 14)} 小步走，也是在往前走。</div>
          </section>

          <section class="card water-card">
            <div class="water-head">
              <div>
                <div class="eyebrow">Hydration</div>
                <h2 class="section-title" style="margin-top:4px">${icon('waves', '', 18)} 今天的水分</h2>
                <p class="section-sub">每次喝一点，身体会慢慢记住这份照顾。</p>
              </div>
              <div class="water-goal-control">
                <button type="button" class="icon-btn sm padded" data-water-goal="-1" aria-label="减少每日目标"${goal <= 4 ? ' disabled' : ''}>${icon('minus', '', 14)}</button>
                <span>目标 ${goal} 杯</span>
                <button type="button" class="icon-btn sm padded" data-water-goal="1" aria-label="增加每日目标"${goal >= 12 ? ' disabled' : ''}>${icon('plus', '', 14)}</button>
              </div>
            </div>
            <div class="water-summary">
              <div class="water-ring" style="--water-progress:${Math.min(100, Math.round((count / goal) * 100))}%">
                <div><strong>${count}</strong><span>/ ${goal} 杯</span></div>
              </div>
              <div class="water-summary-copy">
                <strong>${count >= goal ? '今天的水分达标了 🎉' : count === 0 ? '先喝一杯水吧' : '继续保持，别忘了喝水'}</strong>
                <p>${count >= goal ? '做得好，记得早些休息。' : `还差 ${Math.max(0, goal - count)} 杯，慢慢补上就好。`}</p>
                <div class="water-steppers">
                  <button type="button" class="btn sm" data-water-delta="-1"${count <= 0 ? ' disabled' : ''}>${icon('minus', '', 14)} 少一杯</button>
                  <button type="button" class="btn sm primary" data-water-delta="1"${count >= 12 ? ' disabled' : ''}>${icon('plus', '', 14)} 喝了一杯</button>
                </div>
              </div>
            </div>
            <div class="water-cup-grid">${Array.from({ length: goal }, (_, index) => cupMarkup(index, goal, count)).join('')}</div>
            <div class="water-week">
              <div class="water-week-head"><span>最近 7 天</span><span>每杯约 250ml</span></div>
              <div class="water-bars">
                ${weekWater.map((day) => `<div class="water-bar-col${day.isToday ? ' is-today' : ''}" title="${formatDateCN(day.date, { weekday: true })} · ${day.count} 杯">
                  <span class="water-bar-count">${day.count || ''}</span>
                  <div class="water-bar-track"><span style="height:${Math.max(day.count ? 8 : 0, (day.count / maxWeekWater) * 100)}%"></span></div>
                  <span class="water-bar-label">${day.label}</span>
                </div>`).join('')}
              </div>
            </div>
          </section>
        </div>
      </div>
    `;
  },

  mount(root, ctx) {
    const habits = store.state.habits;

    root.addEventListener('click', async (event) => {
      if (event.target.closest('[data-habit-new]')) {
        habitModal(ctx);
        return;
      }
      const toggle = event.target.closest('[data-habit-toggle]');
      if (toggle) {
        const habit = habits.items.find((item) => item.id === toggle.dataset.habitToggle);
        if (!habit) return;
        habit.records = habit.records || {};
        const key = todayKey();
        if (habit.records[key]) delete habit.records[key];
        else habit.records[key] = true;
        store.save();
        ctx.navigate('habits');
        return;
      }
      const edit = event.target.closest('[data-habit-edit]');
      if (edit) {
        const habit = habits.items.find((item) => item.id === edit.dataset.habitEdit);
        if (habit) habitModal(ctx, habit);
        return;
      }
      const del = event.target.closest('[data-habit-delete]');
      if (del) {
        const habit = habits.items.find((item) => item.id === del.dataset.habitDelete);
        if (!habit) return;
        const ok = await confirmDialog({
          title: '删除这个习惯？',
          message: `「${habit.name}」的打卡记录会一起删除。`,
          confirmLabel: '删除习惯',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        habits.items = habits.items.filter((item) => item.id !== habit.id);
        store.save();
        showToast('习惯已删除', { type: 'info' });
        ctx.navigate('habits');
        return;
      }
      const delta = event.target.closest('[data-water-delta]');
      if (delta) {
        habits.water = habits.water || {};
        const key = todayKey();
        const current = waterCount();
        const next = Math.max(0, Math.min(12, current + Number(delta.dataset.waterDelta)));
        if (next === current) return;
        habits.water[key] = next;
        store.save();
        ctx.navigate('habits');
        return;
      }
      const goalButton = event.target.closest('[data-water-goal]');
      if (goalButton) {
        const next = Math.max(4, Math.min(12, Number(habits.waterGoal || 8) + Number(goalButton.dataset.waterGoal)));
        habits.waterGoal = next;
        store.save();
        ctx.navigate('habits');
        return;
      }
      const cup = event.target.closest('[data-water-set]');
      if (cup) {
        habits.water = habits.water || {};
        const key = todayKey();
        const target = Number(cup.dataset.waterSet);
        const current = waterCount();
        habits.water[key] = current === target ? Math.max(0, target - 1) : target;
        store.save();
        ctx.navigate('habits');
      }
    });
  }
};
