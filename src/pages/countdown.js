import { store } from '../store.js';
import { icon } from '../icons.js';
import { addDays, dateKey, daysUntil, escapeHTML, formatDateCN, nowISO, uid } from '../utils.js';
import { confirmDialog, openModal, showToast } from '../ui.js';

function sortedCountdowns(list) {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const da = daysUntil(a.date);
    const db = daysUntil(b.date);
    const aPast = da < 0;
    const bPast = db < 0;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return aPast ? db - da : da - db;
  });
}

function daysCopy(days) {
  if (days === 0) return { big: '今天', label: '就是今天', suffix: '' };
  if (days < 0) return { big: String(Math.abs(days)), label: '已经过去', suffix: '天' };
  return { big: String(days), label: '还有', suffix: '天' };
}

function openCountdownModal(ctx, existing = null) {
  const isNew = !existing;
  const item = existing || {
    id: uid('count'),
    title: '',
    date: dateKey(addDays(new Date(), 30)),
    note: '',
    color: '#a8624f',
    pinned: false,
    createdAt: nowISO()
  };
  openModal({
    title: isNew ? '添加倒数日' : '编辑倒数日',
    subtitle: '把重要的那一天放在眼前，日子会变得更有方向。',
    iconName: 'countdown',
    size: 'sm',
    content: `
      <div class="form-stack">
        <div class="field"><label for="countdown-title">目标名称</label><input class="input" id="countdown-title" type="text" maxlength="30" value="${escapeHTML(item.title)}" placeholder="例如：期末考试 / 毕业答辩"></div>
        <div class="field"><label for="countdown-date">目标日期</label><input class="input" id="countdown-date" type="date" value="${escapeHTML(item.date)}"></div>
        <div class="field"><label for="countdown-note">备注</label><textarea class="textarea" id="countdown-note" rows="3" maxlength="160" placeholder="想对那天的自己说些什么？">${escapeHTML(item.note || '')}</textarea></div>
        <div class="countdown-form-row">
          <div class="field"><label for="countdown-color">颜色</label><input class="input countdown-color-input" id="countdown-color" type="color" value="${escapeHTML(item.color || '#a8624f')}"></div>
          <label class="countdown-pin-check"><input type="checkbox" id="countdown-pinned"${item.pinned ? ' checked' : ''}><span>${icon('pin', '', 14)} 置顶显示</span></label>
        </div>
      </div>`,
    footer: `<button type="button" class="btn" data-countdown-cancel>取消</button><button type="button" class="btn primary" data-countdown-save>${isNew ? '添加倒数日' : '保存修改'}</button>`,
    onMount(handle) {
      const titleInput = handle.body.querySelector('#countdown-title');
      const dateInput = handle.body.querySelector('#countdown-date');
      const noteInput = handle.body.querySelector('#countdown-note');
      const colorInput = handle.body.querySelector('#countdown-color');
      const pinnedInput = handle.body.querySelector('#countdown-pinned');
      const save = () => {
        const title = String(titleInput?.value || '').trim();
        const date = String(dateInput?.value || '').trim();
        if (!title || !date) {
          showToast('请把目标名称和日期填写完整', { type: 'warn' });
          (title ? dateInput : titleInput)?.focus();
          return;
        }
        item.title = title;
        item.date = date;
        item.note = String(noteInput?.value || '').trim();
        item.color = colorInput?.value || '#a8624f';
        item.pinned = Boolean(pinnedInput?.checked);
        if (isNew) store.state.countdowns.push(item);
        store.save();
        handle.close();
        showToast(isNew ? '倒数日已添加' : '倒数日已更新');
        ctx.navigate('countdown');
      };
      handle.footer.querySelector('[data-countdown-cancel]')?.addEventListener('click', () => handle.close());
      handle.footer.querySelector('[data-countdown-save]')?.addEventListener('click', save);
      titleInput?.addEventListener('keydown', (event) => {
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
    const state = store.state;
    const list = state.countdowns || [];
    if (!list.length) {
      return `<div class="page countdown-page"><div class="page-head"><div class="page-head-main"><div class="page-kicker">${icon('countdown', '', 14)} Milestones</div><h1 class="page-title">给重要的日子，留一个位置</h1><p class="page-sub">看得见的目标，更容易走到。</p></div></div>
        <div class="card empty-state countdown-empty-page"><div class="empty-icon">${icon('countdown', '', 28)}</div><div class="empty-title">还没有倒数日</div><div class="empty-text">添加一个重要的日子，让时间有一个清晰的去向。</div><button type="button" class="btn primary" data-countdown-new>${icon('plus', '', 15)} 添加倒数日</button></div></div>`;
    }
    const sorted = sortedCountdowns(list);
    const upcoming = sorted.filter((item) => daysUntil(item.date) >= 0);
    const hero = upcoming[0] || sorted[0];
    const heroDays = daysUntil(hero.date);
    const heroCopy = daysCopy(heroDays);
    const upcomingCount = upcoming.length;

    return `
      <div class="page countdown-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('countdown', '', 14)} Milestones</div>
            <h1 class="page-title">给重要的日子，留一个位置</h1>
            <p class="page-sub">把远处的目标拉到眼前，每一天就都有了刻度。</p>
          </div>
          <div class="page-head-actions">
            <button type="button" class="btn primary" data-countdown-new>${icon('plus', '', 15)} 添加倒数日</button>
          </div>
        </div>

        <section class="countdown-hero" style="--cd-color:${hero.color || '#a8624f'}">
          <div class="countdown-hero-glow"></div>
          <div class="countdown-hero-copy">
            <div class="countdown-hero-kicker">${icon('flag', '', 15)} ${heroDays >= 0 ? '下一个重要日子' : '最近走过的日子'}</div>
            <h2>${escapeHTML(hero.title)}</h2>
            <p>${escapeHTML(hero.note || '慢慢来，每天都要算数。')}</p>
            <div class="countdown-hero-date">${icon('calendar', '', 14)} ${escapeHTML(formatDateCN(hero.date, { year: true, weekday: true }))}</div>
          </div>
          <div class="countdown-hero-number">
            <span class="countdown-hero-label">${heroCopy.label}</span>
            <strong>${heroCopy.big}</strong>
            <span class="countdown-hero-suffix">${heroCopy.suffix}</span>
          </div>
        </section>

        <div class="countdown-overview">
          <span class="chip">${icon('countdown', '', 14)} 共 ${list.length} 个目标</span>
          <span class="chip neutral">${icon('calendar', '', 14)} ${upcomingCount} 个还在等待</span>
          <span class="countdown-overview-note">${icon('info', '', 14)} 点击卡片上的图钉可以置顶</span>
        </div>

        <section class="countdown-grid">
          ${sorted.map((item) => {
            const days = daysUntil(item.date);
            const copy = daysCopy(days);
            const past = days < 0;
            return `<article class="card countdown-card${past ? ' is-past' : ''}${item.pinned ? ' is-pinned' : ''}" style="--cd-color:${item.color || '#a8624f'}">
              <div class="countdown-card-top">
                <span class="countdown-card-flag">${icon('flag', '', 15)} ${item.pinned ? '置顶目标' : past ? '已走过' : '等待中'}</span>
                <div class="countdown-card-actions">
                  <button type="button" class="icon-btn sm${item.pinned ? ' on' : ''}" data-countdown-pin="${escapeHTML(item.id)}" title="${item.pinned ? '取消置顶' : '置顶'}" aria-label="${item.pinned ? '取消置顶' : '置顶'}">${icon('pin', '', 14)}</button>
                  <button type="button" class="icon-btn sm" data-countdown-edit="${escapeHTML(item.id)}" title="编辑" aria-label="编辑">${icon('edit', '', 14)}</button>
                  <button type="button" class="icon-btn sm danger" data-countdown-delete="${escapeHTML(item.id)}" title="删除" aria-label="删除">${icon('trash', '', 14)}</button>
                </div>
              </div>
              <div class="countdown-card-number">
                <span>${copy.label}</span><strong>${copy.big}</strong><em>${copy.suffix}</em>
              </div>
              <h3>${escapeHTML(item.title)}</h3>
              <div class="countdown-card-date">${icon('calendar', '', 13)} ${escapeHTML(formatDateCN(item.date, { year: true }))}</div>
              <p class="countdown-card-note">${escapeHTML(item.note || '把每一天过好，就是最好的准备。')}</p>
            </article>`;
          }).join('')}
        </section>
      </div>
    `;
  },

  mount(root, ctx) {
    root.addEventListener('click', async (event) => {
      if (event.target.closest('[data-countdown-new]')) {
        openCountdownModal(ctx);
        return;
      }
      const pinButton = event.target.closest('[data-countdown-pin]');
      if (pinButton) {
        const item = store.state.countdowns.find((entry) => entry.id === pinButton.dataset.countdownPin);
        if (!item) return;
        item.pinned = !item.pinned;
        store.save();
        ctx.navigate('countdown');
        return;
      }
      const editButton = event.target.closest('[data-countdown-edit]');
      if (editButton) {
        const item = store.state.countdowns.find((entry) => entry.id === editButton.dataset.countdownEdit);
        if (item) openCountdownModal(ctx, item);
        return;
      }
      const deleteButton = event.target.closest('[data-countdown-delete]');
      if (deleteButton) {
        const item = store.state.countdowns.find((entry) => entry.id === deleteButton.dataset.countdownDelete);
        if (!item) return;
        const ok = await confirmDialog({
          title: '删除这个倒数日？',
          message: `「${item.title}」会从倒数日列表中移除。`,
          confirmLabel: '删除倒数日',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        store.state.countdowns = store.state.countdowns.filter((entry) => entry.id !== item.id);
        store.save();
        showToast('倒数日已删除', { type: 'info' });
        ctx.navigate('countdown');
      }
    });
  }
};
