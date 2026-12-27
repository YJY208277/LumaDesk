import { store } from '../store.js';
import { icon } from '../icons.js';
import { addDays, dateKey, daysUntil, escapeHTML, formatDateCN, nowISO, truncate, uid } from '../utils.js';
import { confirmDialog, openModal, showToast } from '../ui.js';

const INTERVALS = [0, 1, 3, 7, 15, 30, 60];
const STAGE_LABELS = ['新卡', '初见', '熟悉', '掌握', '巩固', '长期'];
const DECK_COLORS = ['#607f6c', '#b4875d', '#6e86a0', '#9a7189', '#b67c64', '#5d748b'];
let studyActive = false;
let studyFinished = false;
let studyQueue = [];
let studyIndex = 0;
let flipped = false;
let studyCounts = { again: 0, hard: 0, easy: 0 };

function todayKey() {
  return dateKey();
}

function isDue(card) {
  return !card.nextDue || daysUntil(card.nextDue) <= 0;
}

function dueCards(deck) {
  return (deck.cards || []).filter(isDue);
}

function stageLabel(card) {
  return STAGE_LABELS[Math.min(card.stage || 0, STAGE_LABELS.length - 1)] || '新卡';
}

function applyRating(card, rating) {
  const today = new Date();
  card.lastReviewed = dateKey(today);
  if (rating === 'again') {
    card.stage = 0;
    card.nextDue = dateKey(today);
  } else if (rating === 'hard') {
    card.stage = Math.max(0, (card.stage || 0) - 1);
    card.nextDue = dateKey(addDays(today, 1));
  } else {
    card.stage = Math.min((card.stage || 0) + 1, INTERVALS.length - 1);
    card.nextDue = dateKey(addDays(today, INTERVALS[card.stage]));
  }
}

function openDeckModal(ctx, existing = null) {
  const isNew = !existing;
  const deck = existing || {
    id: uid('deck'),
    name: '',
    description: '',
    color: DECK_COLORS[(store.state.decks.length) % DECK_COLORS.length],
    createdAt: nowISO(),
    cards: []
  };
  const modal = openModal({
    title: isNew ? '新建卡组' : '编辑卡组',
    subtitle: isNew ? '一个卡组只装同一类知识，复习起来更轻松。' : '修改卡组信息和颜色。',
    iconName: 'flashcards',
    size: 'sm',
    content: `
      <div class="form-stack">
        <div class="field"><label for="deck-name">卡组名称</label><input class="input" id="deck-name" type="text" maxlength="40" value="${escapeHTML(deck.name)}" placeholder="例如：408 高频考点"></div>
        <div class="field"><label for="deck-desc">简介</label><input class="input" id="deck-desc" type="text" maxlength="60" value="${escapeHTML(deck.description || '')}" placeholder="这个卡组会帮你记住什么？"></div>
        <div class="field"><label for="deck-color">主题色</label><input class="input deck-color-input" id="deck-color" type="color" value="${escapeHTML(deck.color || DECK_COLORS[0])}"></div>
      </div>`,
    footer: `<button type="button" class="btn" data-deck-cancel>取消</button><button type="button" class="btn primary" data-deck-save>${isNew ? '创建卡组' : '保存修改'}</button>`,
    onMount(handle) {
      const nameInput = handle.body.querySelector('#deck-name');
      const descInput = handle.body.querySelector('#deck-desc');
      const colorInput = handle.body.querySelector('#deck-color');
      const save = () => {
        const name = String(nameInput?.value || '').trim();
        if (!name) {
          showToast('先给卡组起个名字', { type: 'warn' });
          nameInput?.focus();
          return;
        }
        deck.name = name;
        deck.description = String(descInput?.value || '').trim();
        deck.color = colorInput?.value || DECK_COLORS[0];
        if (isNew) {
          store.state.decks.unshift(deck);
          store.state.ui.selectedDeckId = deck.id;
        }
        studyActive = false;
        studyFinished = false;
        flipped = false;
        store.save();
        handle.close();
        showToast(isNew ? '卡组已创建' : '卡组信息已更新');
        ctx.navigate('flashcards');
      };
      handle.footer.querySelector('[data-deck-cancel]')?.addEventListener('click', () => handle.close());
      handle.footer.querySelector('[data-deck-save]')?.addEventListener('click', save);
      [nameInput, descInput].forEach((input) => input?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          save();
        }
      }));
    }
  });
  return modal;
}

function openCardModal(ctx, deck, existing = null) {
  const isNew = !existing;
  const card = existing || {
    id: uid('card'),
    front: '',
    back: '',
    stage: 0,
    nextDue: todayKey(),
    lastReviewed: null
  };
  openModal({
    title: isNew ? '添加卡片' : '编辑卡片',
    subtitle: '正面是问题，反面是答案。用自己的话写，记忆会更牢。',
    iconName: 'flashcards',
    size: 'md',
    content: `
      <div class="form-stack">
        <div class="field"><label for="card-front">正面 · 问题</label><textarea class="textarea" id="card-front" rows="3" maxlength="300" placeholder="这张卡片要提醒你想起来什么？">${escapeHTML(card.front)}</textarea></div>
        <div class="field"><label for="card-back">反面 · 答案</label><textarea class="textarea" id="card-back" rows="4" maxlength="500" placeholder="答案尽量简短、准确，最好能讲成一个完整的句子。">${escapeHTML(card.back)}</textarea></div>
      </div>`,
    footer: `<button type="button" class="btn" data-card-cancel>取消</button><button type="button" class="btn primary" data-card-save>${isNew ? '添加到卡组' : '保存修改'}</button>`,
    onMount(handle) {
      const frontInput = handle.body.querySelector('#card-front');
      const backInput = handle.body.querySelector('#card-back');
      const save = () => {
        const front = String(frontInput?.value || '').trim();
        const back = String(backInput?.value || '').trim();
        if (!front || !back) {
          showToast('正反两面都需要填写', { type: 'warn' });
          (front ? backInput : frontInput)?.focus();
          return;
        }
        card.front = front;
        card.back = back;
        if (isNew) {
          card.stage = 0;
          card.nextDue = todayKey();
          deck.cards = [...(deck.cards || []), card];
        }
        store.save();
        handle.close();
        showToast(isNew ? '卡片已添加' : '卡片已更新');
        ctx.navigate('flashcards');
      };
      handle.footer.querySelector('[data-card-cancel]')?.addEventListener('click', () => handle.close());
      handle.footer.querySelector('[data-card-save]')?.addEventListener('click', save);
    }
  });
}

function studyCardHtml(deck, card) {
  return `
    <div class="flashcard-study-head">
      <button type="button" class="btn sm ghost" data-flash-exit>${icon('arrowLeft', '', 15)} 返回卡组</button>
      <div class="flashcard-study-title">${icon('flashcards', '', 16)} ${escapeHTML(deck.name)}</div>
      <div class="flashcard-progress-label">${studyIndex + 1} / ${studyQueue.length}</div>
    </div>
    <div class="flashcard-progress"><span style="width:${Math.round((studyIndex / studyQueue.length) * 100)}%"></span></div>
    <div class="flashcard-stage">
      <div class="flashcard${flipped ? ' is-flipped' : ''}" id="flashcard" tabindex="0" role="button" aria-label="点击翻转卡片" aria-pressed="${flipped}">
        <div class="flashcard-inner">
          <div class="flashcard-face flashcard-front">
            <div class="flashcard-face-label">问题 · ${icon('sparkles', '', 14)}</div>
            <div class="flashcard-content">${escapeHTML(card.front)}</div>
            <div class="flashcard-face-hint">点击卡片或按空格翻看答案</div>
          </div>
          <div class="flashcard-face flashcard-back">
            <div class="flashcard-face-label">答案 · ${icon('check', '', 14)}</div>
            <div class="flashcard-content">${escapeHTML(card.back)}</div>
            <div class="flashcard-face-hint">${stageLabel(card)} · ${card.nextDue ? `下次复习 ${formatDateCN(card.nextDue, { short: true })}` : '今天开始'}</div>
          </div>
        </div>
      </div>
    </div>
    <div class="flashcard-answer-hint" id="flashcard-answer-hint">${flipped ? '记住多少？选一个符合你真实感受的答案。' : '先在脑海里想一想，再翻面确认答案。'}</div>
    <div class="flashcard-rating">
      <button type="button" class="rating-btn again" data-flash-rate="again"${flipped ? '' : ' disabled'}>${icon('refresh', '', 15)}<span>重来</span><small>还没记牢</small></button>
      <button type="button" class="rating-btn hard" data-flash-rate="hard"${flipped ? '' : ' disabled'}>${icon('moon', '', 15)}<span>有点难</span><small>需要再练</small></button>
      <button type="button" class="rating-btn easy" data-flash-rate="easy"${flipped ? '' : ' disabled'}>${icon('sun', '', 15)}<span>记得</span><small>下次更久</small></button>
    </div>
    <div class="flashcard-key-hint">Space 翻面 <span>·</span> 1 重来 <span>·</span> 2 有点难 <span>·</span> 3 记得</div>`;
}

export default {
  render() {
    const state = store.state;
    const decks = state.decks || [];
    const deck = decks.find((item) => item.id === state.ui.selectedDeckId) || decks[0] || null;
    if (!deck) {
      return `<div class="page flashcards-page"><div class="page-head"><div class="page-head-main"><div class="page-kicker">${icon('flashcards', '', 14)} Spaced repetition</div><h1 class="page-title">把重要的知识，放进记忆里</h1><p class="page-sub">每天一点，让记忆在恰当的时间被重新唤醒。</p></div></div>
        <div class="card empty-state flash-empty-page"><div class="empty-icon">${icon('flashcards', '', 28)}</div><div class="empty-title">还没有卡组</div><div class="empty-text">新建一个卡组，开始制作第一张闪卡。</div><button type="button" class="btn primary" data-flash-new-deck>${icon('plus', '', 15)} 新建卡组</button></div>
      </div>`;
    }
    const cards = deck.cards || [];
    const due = dueCards(deck);
    const mastered = cards.filter((card) => (card.stage || 0) >= 3).length;
    const decksWithDue = decks.map((item) => ({ id: item.id, due: dueCards(item).length }));
    const currentCard = studyActive && studyQueue.length ? cards.find((card) => card.id === studyQueue[studyIndex]) || null : null;

    if (studyActive && !studyFinished && currentCard) {
      return `<div class="page flashcards-page flash-study-page">
        <div class="page-head"><div class="page-head-main"><div class="page-kicker">${icon('flashcards', '', 14)} Spaced repetition</div><h1 class="page-title">把重要的知识，放进记忆里</h1></div></div>
        <div class="flashcard-study card">${studyCardHtml(deck, currentCard)}</div>
      </div>`;
    }

    if (studyActive && studyFinished) {
      const total = studyQueue.length;
      return `<div class="page flashcards-page">
        <div class="page-head"><div class="page-head-main"><div class="page-kicker">${icon('flashcards', '', 14)} Spaced repetition</div><h1 class="page-title">这一轮复习完成了</h1><p class="page-sub">记忆不是一次性存进去，而是在一次次回忆里变得清晰。</p></div></div>
        <div class="card flash-summary">
          <div class="flash-summary-icon">${icon('sparkles', '', 36)}</div>
          <h2>${escapeHTML(deck.name)}，今天又向前走了一小步</h2>
          <p>完成 ${total} 张卡片，其中「记得」${studyCounts.easy} 张，「有点难」${studyCounts.hard} 张，「重来」${studyCounts.again} 张。</p>
          <div class="flash-summary-stats">
            <div><strong>${studyCounts.easy}</strong><span>记得</span></div>
            <div><strong>${studyCounts.hard}</strong><span>需要再练</span></div>
            <div><strong>${studyCounts.again}</strong><span>重新开始</span></div>
          </div>
          <button type="button" class="btn primary" data-flash-exit>${icon('arrowLeft', '', 15)} 回到卡组</button>
        </div>
      </div>`;
    }

    return `
      <div class="page flashcards-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('flashcards', '', 14)} Spaced repetition</div>
            <h1 class="page-title">把重要的知识，放进记忆里</h1>
            <p class="page-sub">每天一点，让记忆在恰当的时间被重新唤醒。</p>
          </div>
          <div class="page-head-actions">
            <button type="button" class="btn primary" data-flash-new-deck>${icon('plus', '', 15)} 新建卡组</button>
          </div>
        </div>

        <div class="flashcards-workspace">
          <aside class="card flash-decks-panel">
            <div class="flash-decks-head">
              <div class="notes-panel-title">${icon('flashcards', '', 16)} 我的卡组</div>
              <span class="count-pill">${decks.length}</span>
            </div>
            <div class="deck-list">
              ${decks.map((item) => `<button type="button" class="deck-item${item.id === deck.id ? ' is-active' : ''}" data-flash-deck="${escapeHTML(item.id)}">
                <span class="deck-color-dot" style="background:${item.color}"></span>
                <span class="deck-item-copy"><strong>${escapeHTML(item.name || '未命名卡组')}</strong><span>${item.cards?.length || 0} 张卡片</span></span>
                ${decksWithDue.find((entry) => entry.id === item.id)?.due ? `<span class="due-badge">${decksWithDue.find((entry) => entry.id === item.id).due}</span>` : ''}
              </button>`).join('')}
            </div>
            <div class="flash-memory-note">${icon('sparkles', '', 15)}<div><strong>间隔重复</strong><p>在快要忘记的时候复习，记忆会停留得更久。</p></div></div>
          </aside>

          <section class="card flash-main-panel">
            <div class="flash-deck-head">
              <div class="flash-deck-title-wrap">
                <span class="deck-color-dot large" style="background:${deck.color}"></span>
                <div><h2>${escapeHTML(deck.name || '未命名卡组')}</h2><p>${escapeHTML(deck.description || '把需要记住的内容，做成一张张卡片。')}</p></div>
              </div>
              <div class="flash-deck-actions">
                <button type="button" class="btn sm ghost" data-flash-edit-deck>${icon('edit', '', 14)} 编辑</button>
                <button type="button" class="btn sm ghost" data-flash-delete-deck>${icon('trash', '', 14)} 删除</button>
              </div>
            </div>
            <div class="flash-deck-stats">
              <div><span>今日到期</span><strong>${due.length}</strong><small>张卡片</small></div>
              <div><span>全部卡片</span><strong>${cards.length}</strong><small>张卡片</small></div>
              <div><span>已经掌握</span><strong>${mastered}</strong><small>张卡片</small></div>
              <div class="flash-mastery"><span>掌握进度</span><div class="progress"><span style="width:${cards.length ? Math.round((mastered / cards.length) * 100) : 0}%"></span></div><small>${cards.length ? Math.round((mastered / cards.length) * 100) : 0}%</small></div>
            </div>
            <div class="flash-deck-start">
              <div><strong>${due.length ? `今天有 ${due.length} 张卡片等你复习` : '今天的复习已经清空'}</strong><p>${due.length ? '不需要一次记住全部，一张一张来就好。' : '如果还想多练一会儿，可以自由复习全部卡片。'}</p></div>
              <button type="button" class="btn primary" data-flash-start${cards.length ? '' : ' disabled'}>${icon('play', '', 15)} ${due.length ? '开始复习' : '自由复习'}</button>
            </div>
            <div class="flash-card-list-head">
              <div class="notes-panel-title">${icon('list', '', 16)} 卡片列表</div>
              <button type="button" class="btn sm" data-flash-add-card>${icon('plus', '', 14)} 添加卡片</button>
            </div>
            <div class="flashcard-list">
              ${cards.length
                ? cards.map((card) => `<div class="flashcard-row">
                    <div class="flashcard-row-index">${String(cards.indexOf(card) + 1).padStart(2, '0')}</div>
                    <div class="flashcard-row-copy">
                      <div class="flashcard-row-front">${escapeHTML(truncate(card.front, 80))}</div>
                      <div class="flashcard-row-back">${escapeHTML(truncate(card.back, 100))}</div>
                    </div>
                    <div class="flashcard-row-meta"><span class="chip neutral">${escapeHTML(stageLabel(card))}</span><span>${card.nextDue ? escapeHTML(formatDateCN(card.nextDue, { short: true })) : '未安排'}</span></div>
                    <div class="flashcard-row-actions">
                      <button type="button" class="icon-btn sm" data-flash-edit-card="${escapeHTML(card.id)}" title="编辑卡片" aria-label="编辑卡片">${icon('edit', '', 14)}</button>
                      <button type="button" class="icon-btn sm danger" data-flash-delete-card="${escapeHTML(card.id)}" title="删除卡片" aria-label="删除卡片">${icon('trash', '', 14)}</button>
                    </div>
                  </div>`).join('')
                : `<div class="empty-state"><div class="empty-icon">${icon('flashcards', '', 24)}</div><div class="empty-title">这个卡组还没有卡片</div><div class="empty-text">添加第一张卡片，把想记住的问题写下来。</div><button type="button" class="btn sm primary" data-flash-add-card>${icon('plus', '', 14)} 添加卡片</button></div>`}
            </div>
          </section>
        </div>
      </div>
    `;
  },

  mount(root, ctx) {
    const state = store.state;
    const decks = state.decks || [];
    const deck = decks.find((item) => item.id === state.ui.selectedDeckId) || decks[0] || null;

    const toggleFlip = () => {
      if (!studyActive || studyFinished) return;
      flipped = !flipped;
      const cardEl = root.querySelector('#flashcard');
      cardEl?.classList.toggle('is-flipped', flipped);
      cardEl?.setAttribute('aria-pressed', String(flipped));
      root.querySelectorAll('[data-flash-rate]').forEach((button) => { button.disabled = !flipped; });
      const hint = root.querySelector('#flashcard-answer-hint');
      if (hint) hint.textContent = flipped ? '记住多少？选一个符合你真实感受的答案。' : '先在脑海里想一想，再翻面确认答案。';
    };

    const rate = (rating) => {
      if (!studyActive || studyFinished || !flipped || !deck) return;
      const cardId = studyQueue[studyIndex];
      const card = deck.cards.find((item) => item.id === cardId);
      if (!card) {
        studyIndex += 1;
        flipped = false;
        ctx.navigate('flashcards');
        return;
      }
      applyRating(card, rating);
      studyCounts[rating] += 1;
      studyIndex += 1;
      flipped = false;
      if (studyIndex >= studyQueue.length) {
        studyFinished = true;
      }
      store.save();
      ctx.navigate('flashcards');
    };

    const startStudy = () => {
      if (!deck) return;
      const due = dueCards(deck);
      const queueCards = due.length ? due : deck.cards;
      if (!queueCards.length) {
        showToast('先添加几张卡片再开始复习', { type: 'info' });
        return;
      }
      studyQueue = queueCards.map((card) => card.id);
      studyIndex = 0;
      studyCounts = { again: 0, hard: 0, easy: 0 };
      studyFinished = false;
      flipped = false;
      studyActive = true;
      ctx.navigate('flashcards');
    };

    root.addEventListener('click', async (event) => {
      if (event.target.closest('[data-flash-new-deck]')) {
        openDeckModal(ctx);
        return;
      }
      if (event.target.closest('#flashcard')) {
        toggleFlip();
        return;
      }
      const deckButton = event.target.closest('[data-flash-deck]');
      if (deckButton) {
        studyActive = false;
        studyFinished = false;
        flipped = false;
        store.state.ui.selectedDeckId = deckButton.dataset.flashDeck;
        store.save();
        ctx.navigate('flashcards');
        return;
      }
      if (event.target.closest('[data-flash-edit-deck]')) {
        if (deck) openDeckModal(ctx, deck);
        return;
      }
      if (event.target.closest('[data-flash-delete-deck]')) {
        if (!deck) return;
        if (decks.length <= 1) {
          showToast('至少保留一个卡组', { type: 'warn' });
          return;
        }
        const ok = await confirmDialog({
          title: '删除这个卡组？',
          message: `「${deck.name || '未命名卡组'}」中的 ${deck.cards?.length || 0} 张卡片会一起删除。`,
          confirmLabel: '删除卡组',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        store.state.decks = state.decks.filter((item) => item.id !== deck.id);
        store.state.ui.selectedDeckId = store.state.decks[0]?.id || null;
        studyActive = false;
        studyFinished = false;
        store.save();
        showToast('卡组已删除', { type: 'info' });
        ctx.navigate('flashcards');
        return;
      }
      if (event.target.closest('[data-flash-add-card]')) {
        if (deck) openCardModal(ctx, deck);
        return;
      }
      const editCard = event.target.closest('[data-flash-edit-card]');
      if (editCard && deck) {
        const card = deck.cards.find((item) => item.id === editCard.dataset.flashEditCard);
        if (card) openCardModal(ctx, deck, card);
        return;
      }
      const deleteCard = event.target.closest('[data-flash-delete-card]');
      if (deleteCard && deck) {
        const card = deck.cards.find((item) => item.id === deleteCard.dataset.flashDeleteCard);
        if (!card) return;
        const ok = await confirmDialog({
          title: '删除这张卡片？',
          message: `「${truncate(card.front, 36)}」会从卡组中移除。`,
          confirmLabel: '删除卡片',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        deck.cards = deck.cards.filter((item) => item.id !== card.id);
        store.save();
        showToast('卡片已删除', { type: 'info' });
        ctx.navigate('flashcards');
        return;
      }
      if (event.target.closest('[data-flash-start]')) {
        startStudy();
        return;
      }
      if (event.target.closest('[data-flash-exit]')) {
        studyActive = false;
        studyFinished = false;
        flipped = false;
        ctx.navigate('flashcards');
        return;
      }
      const rateButton = event.target.closest('[data-flash-rate]');
      if (rateButton) rate(rateButton.dataset.flashRate);
    });

    const handleKey = (event) => {
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('.modal-layer')) return;
      if (!studyActive || studyFinished) return;
      const cardEl = root.querySelector('#flashcard');
      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        if (cardEl?.matches(':focus') || document.activeElement === document.body) toggleFlip();
        else toggleFlip();
      } else if (event.key === '1') rate('again');
      else if (event.key === '2') rate('hard');
      else if (event.key === '3') rate('easy');
    };
    if (studyActive && !studyFinished) document.addEventListener('keydown', handleKey);
    root.querySelector('#flashcard')?.focus({ preventScroll: true });

    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }
};
