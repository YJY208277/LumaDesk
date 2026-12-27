import { store } from '../store.js';
import { icon } from '../icons.js';
import { PRIORITIES, TASK_CATEGORIES } from '../seed.js';
import {
  dateKey, daysUntil, escapeHTML, formatDateCN, nowISO, uid
} from '../utils.js';
import { confirmDialog, openModal, showToast } from '../ui.js';

const viewState = {
  filter: '全部',
  category: '全部',
  query: ''
};

const FILTERS = ['全部', '待办', '已完成', '今天', '高优先级'];

const CATEGORY_CHIP = {
  论文: 'amber',
  学习: 'blue',
  复习: 'green',
  生活: 'plum',
  其他: 'neutral'
};

function priorityOf(id) {
  return PRIORITIES.find((item) => item.id === id) || PRIORITIES[1];
}

function subtaskStats(task) {
  const total = task.subtasks?.length || 0;
  const done = task.subtasks?.filter((item) => item.done).length || 0;
  return { total, done, percent: total ? Math.round((done / total) * 100) : task.done ? 100 : 0 };
}

function dueInfo(task) {
  if (!task.due) return { text: '未设置截止日', overdue: false, today: false };
  const diff = daysUntil(task.due);
  if (diff < 0) return { text: `已逾期 ${Math.abs(diff)} 天`, overdue: true, today: false };
  if (diff === 0) return { text: '今天截止', overdue: false, today: true };
  if (diff === 1) return { text: '明天截止', overdue: false, today: false };
  return { text: `${formatDateCN(task.due, { short: true })} 截止`, overdue: false, today: false };
}

function matchesView(task) {
  const today = dateKey();
  if (viewState.filter === '待办' && task.done) return false;
  if (viewState.filter === '已完成' && !task.done) return false;
  if (viewState.filter === '今天' && task.due !== today) return false;
  if (viewState.filter === '高优先级' && task.priority !== 'high') return false;
  if (viewState.category !== '全部' && task.category !== viewState.category) return false;
  if (viewState.query) {
    const needle = viewState.query.toLowerCase();
    const haystack = `${task.title} ${task.note || ''} ${task.category || ''}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

function sortedTasks(tasks) {
  return [...tasks].sort((a, b) => {
    if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
    if (a.done && b.done) return String(b.completedAt || '').localeCompare(String(a.completedAt || ''));
    const pa = PRIORITIES.findIndex((item) => item.id === a.priority);
    const pb = PRIORITIES.findIndex((item) => item.id === b.priority);
    if (pa !== pb) return (pa === -1 ? 9 : pa) - (pb === -1 ? 9 : pb);
    const da = a.due || '9999-99-99';
    const db = b.due || '9999-99-99';
    if (da !== db) return da.localeCompare(db);
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

function taskFormHtml(task) {
  const categories = TASK_CATEGORIES.map((category) => `<option value="${escapeHTML(category)}"${task?.category === category ? ' selected' : ''}>${escapeHTML(category)}</option>`).join('');
  const priorities = PRIORITIES.map((priority) => `<option value="${priority.id}"${(task?.priority || 'medium') === priority.id ? ' selected' : ''}>${escapeHTML(priority.label)}</option>`).join('');
  return `
    <form id="task-form" class="form-stack">
      <div class="field">
        <label for="task-title-input">任务名称</label>
        <input class="input" id="task-title-input" name="title" type="text" maxlength="80" required placeholder="例如：完成开题报告技术路线图" value="${escapeHTML(task?.title || '')}">
      </div>
      <div class="field-row">
        <div class="field">
          <label for="task-category-input">分类</label>
          <select class="select" id="task-category-input" name="category">${categories}</select>
        </div>
        <div class="field">
          <label for="task-priority-input">优先级</label>
          <select class="select" id="task-priority-input" name="priority">${priorities}</select>
        </div>
      </div>
      <div class="field">
        <label for="task-due-input">截止日期</label>
        <input class="input" id="task-due-input" name="due" type="date" value="${escapeHTML(task?.due || dateKey())}">
      </div>
      <div class="field">
        <label for="task-note-input">备注 <span class="field-hint">可选</span></label>
        <textarea class="textarea" id="task-note-input" name="note" rows="3" placeholder="写下完成这件事需要注意什么…">${escapeHTML(task?.note || '')}</textarea>
      </div>
      <div class="field">
        <label for="task-subtasks-input">子步骤 <span class="field-hint">每行一个，可留空</span></label>
        <textarea class="textarea" id="task-subtasks-input" name="subtasks" rows="4" placeholder="梳理核心问题\n画技术路线图\n写进开题报告">${escapeHTML((task?.subtasks || []).map((item) => item.title).join('\n'))}</textarea>
      </div>
    </form>
  `;
}

function openTaskModal(editTask, ctx) {
  const isEdit = Boolean(editTask);
  const modal = openModal({
    title: isEdit ? '编辑待办' : '新建待办',
    subtitle: isEdit ? '把任务拆得再小一点，会更容易开始。' : '先写下一件最想推进的事。',
    iconName: isEdit ? 'edit' : 'tasks',
    content: taskFormHtml(editTask),
    footer: `<button type="button" class="btn" data-task-cancel>取消</button><button type="submit" form="task-form" class="btn primary">${icon('save', '', 15)} ${isEdit ? '保存修改' : '添加待办'}</button>`,
    onMount(handle) {
      const form = handle.body.querySelector('#task-form');
      handle.footer.querySelector('[data-task-cancel]')?.addEventListener('click', () => handle.close());
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const formData = new FormData(form);
        const title = String(formData.get('title') || '').trim();
        if (!title) {
          showToast('先给任务起个名字吧', { type: 'warn' });
          form.querySelector('#task-title-input')?.focus();
          return;
        }
        const subtaskLines = String(formData.get('subtasks') || '')
          .split('\n').map((line) => line.trim()).filter(Boolean);
        const previous = new Map((editTask?.subtasks || []).map((item) => [item.title.trim(), item]));
        const subtasks = subtaskLines.map((line) => {
          const existing = previous.get(line);
          return existing ? { ...existing, title: line } : { id: uid('sub'), title: line, done: false };
        });
        const payload = {
          title,
          category: String(formData.get('category') || '其他'),
          priority: String(formData.get('priority') || 'medium'),
          due: String(formData.get('due') || ''),
          note: String(formData.get('note') || '').trim(),
          subtasks
        };
        if (isEdit) {
          Object.assign(editTask, payload);
          if (!editTask.done) editTask.completedAt = null;
        } else {
          store.state.tasks.unshift({
            id: uid('task'),
            ...payload,
            done: false,
            createdAt: nowISO(),
            completedAt: null
          });
        }
        store.save();
        handle.close();
        showToast(isEdit ? '待办已更新' : '新的待办已加入清单');
        ctx.navigate('tasks');
      });
    }
  });
  return modal;
}

export default {
  render() {
    const state = store.state;
    const tasks = sortedTasks(state.tasks);
    const total = tasks.length;
    const done = tasks.filter((task) => task.done).length;
    const open = total - done;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const todayKey = dateKey();
    const dueToday = tasks.filter((task) => task.due === todayKey && !task.done).length;
    const highOpen = tasks.filter((task) => !task.done && task.priority === 'high').length;
    const subtaskTotals = tasks.reduce((acc, task) => {
      const stats = subtaskStats(task);
      return { done: acc.done + stats.done, total: acc.total + stats.total };
    }, { done: 0, total: 0 });
    const visible = tasks.filter(matchesView).length;

    return `
      <div class="page tasks-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('tasks', '', 14)} Task board</div>
            <h1 class="page-title">把今天的事，一件件落下来</h1>
            <p class="page-sub">待办不是压力清单，而是给注意力一个清清楚楚的去处。先做最重要的那一件。</p>
          </div>
          <div class="page-head-actions">
            <button type="button" class="btn primary" id="task-add-btn">${icon('plus', '', 15)} 新建待办</button>
          </div>
        </div>

        <section class="tasks-overview">
          <article class="card tasks-completion-card">
            <div class="completion-ring" style="--p:${percent}">
              <div class="completion-ring-inner">
                <strong>${percent}<span>%</span></strong>
                <span>完成度</span>
              </div>
            </div>
            <div class="tasks-completion-copy">
              <div class="eyebrow">Today's rhythm</div>
              <h2>${open ? `还有 ${open} 件待办，慢慢来` : total ? '清单已经清空，今天很棒' : '还没有待办，写下第一件想做的事'}</h2>
              <p>已完成 ${done} 项，共 ${total} 项任务${subtaskTotals.total ? `；子步骤推进了 ${subtaskTotals.done}/${subtaskTotals.total} 步` : ''}。</p>
            </div>
          </article>
          <article class="card task-mini-metric">
            <span class="task-metric-icon amber">${icon('flag', '', 18)}</span>
            <span class="task-metric-label">高优先级</span>
            <strong>${highOpen}</strong>
            <span class="task-metric-sub">项待处理</span>
          </article>
          <article class="card task-mini-metric">
            <span class="task-metric-icon blue">${icon('calendar', '', 18)}</span>
            <span class="task-metric-label">今天截止</span>
            <strong>${dueToday}</strong>
            <span class="task-metric-sub">项未完成</span>
          </article>
          <article class="card task-mini-metric">
            <span class="task-metric-icon green">${icon('check', '', 18)}</span>
            <span class="task-metric-label">已完成</span>
            <strong>${done}</strong>
            <span class="task-metric-sub">/ ${total} 项</span>
          </article>
        </section>

        <section class="card tasks-toolbar">
          <div class="segmented task-filter-tabs" aria-label="按状态筛选">
            ${FILTERS.map((filter) => `<button type="button" class="${viewState.filter === filter ? 'is-active' : ''}" data-task-filter="${escapeHTML(filter)}">${escapeHTML(filter)}</button>`).join('')}
          </div>
          <div class="tasks-toolbar-right">
            <div class="search-box task-search">
              ${icon('search', '', 15)}
              <input class="input" id="task-search" type="search" placeholder="搜索任务、备注或分类…" value="${escapeHTML(viewState.query)}" aria-label="搜索任务">
            </div>
            <select class="select task-category-filter" id="task-category-filter" aria-label="按分类筛选">
              <option value="全部"${viewState.category === '全部' ? ' selected' : ''}>全部分类</option>
              ${TASK_CATEGORIES.map((category) => `<option value="${escapeHTML(category)}"${viewState.category === category ? ' selected' : ''}>${escapeHTML(category)}</option>`).join('')}
            </select>
          </div>
        </section>

        <section class="card tasks-list-card">
          <div class="tasks-list-head">
            <div class="tasks-list-title">${icon('list', '', 16)} <span id="task-visible-count">显示 ${visible} / ${total} 项</span></div>
            <div class="tasks-list-hint">点击子步骤前的圆点可逐项勾选</div>
          </div>
          <div class="task-list" id="task-list">
            ${tasks.map((task) => {
              const priority = priorityOf(task.priority);
              const stats = subtaskStats(task);
              const due = dueInfo(task);
              const chipClass = CATEGORY_CHIP[task.category] || 'neutral';
              const matches = matchesView(task);
              return `<article class="task-row${task.done ? ' is-done' : ''}" data-task-id="${escapeHTML(task.id)}"${matches ? '' : ' hidden'}>
                <button type="button" class="task-check${task.done ? ' is-checked' : ''}" data-task-toggle="${escapeHTML(task.id)}" aria-label="${task.done ? '恢复为未完成' : '标记为已完成'}：${escapeHTML(task.title)}" title="${task.done ? '恢复为未完成' : '标记为已完成'}">
                  ${task.done ? icon('check', '', 14) : ''}
                </button>
                <div class="task-row-main">
                  <div class="task-row-top">
                    <h3 class="task-row-title">${escapeHTML(task.title)}</h3>
                    <span class="chip ${chipClass}">${escapeHTML(task.category || '其他')}</span>
                    <span class="task-priority" title="${escapeHTML(priority.label)}"><span class="priority-dot" style="background:${priority.color}"></span>${escapeHTML(priority.short)}</span>
                    ${task.due ? `<span class="task-due${due.overdue ? ' is-overdue' : ''}${due.today ? ' is-today' : ''}">${icon('calendar', '', 12)} ${escapeHTML(due.text)}</span>` : ''}
                  </div>
                  ${task.note ? `<p class="task-row-note">${escapeHTML(task.note)}</p>` : ''}
                  ${stats.total
                    ? `<details class="task-subdetails">
                        <summary>
                          <span class="subsummary-label">${icon('list', '', 13)} 子步骤</span>
                          <span class="subsummary-progress"><span class="progress thin" style="width:92px"><span style="width:${stats.percent}%"></span></span></span>
                          <span class="subsummary-count">${stats.done}/${stats.total}</span>
                          ${icon('chevronDown', 'subsummary-chevron', 14)}
                        </summary>
                        <div class="subtask-list">
                          ${task.subtasks.map((sub) => `<div class="subtask-row${sub.done ? ' is-done' : ''}">
                            <button type="button" class="subtask-check${sub.done ? ' is-checked' : ''}" data-subtask-toggle="${escapeHTML(task.id)}" data-subtask-id="${escapeHTML(sub.id)}" aria-label="${sub.done ? '取消完成' : '完成'}：${escapeHTML(sub.title)}">${sub.done ? icon('check', '', 11) : ''}</button>
                            <span class="subtask-title">${escapeHTML(sub.title)}</span>
                          </div>`).join('')}
                        </div>
                      </details>`
                    : ''}
                </div>
                <div class="task-row-actions">
                  <button type="button" class="icon-btn sm" data-task-edit="${escapeHTML(task.id)}" title="编辑待办" aria-label="编辑待办">${icon('edit', '', 15)}</button>
                  <button type="button" class="icon-btn sm danger" data-task-delete="${escapeHTML(task.id)}" title="删除待办" aria-label="删除待办">${icon('trash', '', 15)}</button>
                </div>
              </article>`;
            }).join('')}
          </div>
          <div id="task-empty" class="empty-state"${visible ? ' hidden' : ''}>
            <div class="empty-icon">${icon('leaf', '', 22)}</div>
            <div class="empty-title">${total ? '没有符合当前筛选的任务' : '清单还是空的'}</div>
            <div class="empty-text">${total ? '换一个筛选条件，或者清空搜索词再试试。' : '写下第一件想做的事，让今天有一个具体的起点。'}</div>
            <button type="button" class="btn sm subtle" data-task-clear-filter>${total ? '清空筛选' : '新建第一条待办'}</button>
          </div>
        </section>
      </div>
    `;
  },

  mount(root, ctx) {
    const list = root.querySelector('#task-list');
    const empty = root.querySelector('#task-empty');
    const countLabel = root.querySelector('#task-visible-count');
    const searchInput = root.querySelector('#task-search');
    const categorySelect = root.querySelector('#task-category-filter');
    const filterButtons = Array.from(root.querySelectorAll('[data-task-filter]'));

    const applyLocalFilter = () => {
      const rows = Array.from(list.querySelectorAll('.task-row'));
      let visible = 0;
      rows.forEach((row) => {
        const task = store.state.tasks.find((item) => item.id === row.dataset.taskId);
        const matches = task ? matchesView(task) : false;
        row.hidden = !matches;
        if (matches) visible += 1;
      });
      if (countLabel) countLabel.textContent = `显示 ${visible} / ${rows.length} 项`;
      if (empty) empty.hidden = visible > 0;
      filterButtons.forEach((button) => {
        const active = button.dataset.taskFilter === viewState.filter;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    };

    const clearFilters = () => {
      viewState.filter = '全部';
      viewState.category = '全部';
      viewState.query = '';
      if (searchInput) searchInput.value = '';
      if (categorySelect) categorySelect.value = '全部';
      applyLocalFilter();
    };

    root.addEventListener('click', async (event) => {
      if (event.target.closest('#task-add-btn')) {
        openTaskModal(null, ctx);
        return;
      }
      const filterButton = event.target.closest('[data-task-filter]');
      if (filterButton) {
        viewState.filter = filterButton.dataset.taskFilter;
        applyLocalFilter();
        return;
      }
      if (event.target.closest('[data-task-clear-filter]')) {
        if (!store.state.tasks.length) openTaskModal(null, ctx);
        else clearFilters();
        return;
      }
      const editButton = event.target.closest('[data-task-edit]');
      if (editButton) {
        const task = store.state.tasks.find((item) => item.id === editButton.dataset.taskEdit);
        if (task) openTaskModal(task, ctx);
        return;
      }
      const deleteButton = event.target.closest('[data-task-delete]');
      if (deleteButton) {
        const task = store.state.tasks.find((item) => item.id === deleteButton.dataset.taskDelete);
        if (!task) return;
        const ok = await confirmDialog({
          title: '删除这条待办？',
          message: `「${task.title}」及其子步骤将从清单中移除，且无法恢复。`,
          confirmLabel: '删除待办',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        store.state.tasks = store.state.tasks.filter((item) => item.id !== task.id);
        store.save();
        showToast('待办已删除', { type: 'info' });
        ctx.navigate('tasks');
        return;
      }
      const toggleButton = event.target.closest('[data-task-toggle]');
      if (toggleButton) {
        const task = store.state.tasks.find((item) => item.id === toggleButton.dataset.taskToggle);
        if (!task) return;
        task.done = !task.done;
        task.completedAt = task.done ? nowISO() : null;
        if (task.done) {
          task.subtasks = (task.subtasks || []).map((sub) => ({ ...sub, done: true }));
          showToast('完成一项，往今天的进度里再加一点');
        }
        store.save();
        ctx.navigate('tasks');
        return;
      }
      const subtaskButton = event.target.closest('[data-subtask-toggle]');
      if (subtaskButton) {
        const task = store.state.tasks.find((item) => item.id === subtaskButton.dataset.subtaskToggle);
        const sub = task?.subtasks?.find((item) => item.id === subtaskButton.dataset.subtaskId);
        if (!task || !sub) return;
        sub.done = !sub.done;
        if (task.done) {
          task.done = false;
          task.completedAt = null;
        }
        store.save();
        ctx.navigate('tasks');
      }
    });

    searchInput?.addEventListener('input', () => {
      viewState.query = searchInput.value.trim();
      applyLocalFilter();
    });
    categorySelect?.addEventListener('change', () => {
      viewState.category = categorySelect.value;
      applyLocalFilter();
    });

    applyLocalFilter();
  }
};
