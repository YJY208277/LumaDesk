import { icon } from './icons.js';
import { escapeHTML } from './utils.js';

const modalStack = [];
let toastRoot = null;

function getToastRoot() {
  if (!toastRoot || !toastRoot.isConnected) {
    toastRoot = document.getElementById('toast-stack');
    if (!toastRoot) {
      toastRoot = document.createElement('div');
      toastRoot.id = 'toast-stack';
      toastRoot.className = 'toast-stack';
      toastRoot.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastRoot);
    }
  }
  return toastRoot;
}

export function showToast(message, options = {}) {
  const root = getToastRoot();
  const type = options.type || 'success';
  const iconName = type === 'error' ? 'info' : type === 'warn' ? 'info' : 'check';
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `${icon(iconName, '', 16)}<span>${escapeHTML(message)}</span>`;
  root.appendChild(toast);
  while (root.children.length > 4) root.firstElementChild?.remove();
  const duration = Number(options.duration) || 2600;
  const timer = setTimeout(() => {
    toast.classList.add('out');
    setTimeout(() => toast.remove(), 230);
  }, duration);
  toast.addEventListener('click', () => {
    clearTimeout(timer);
    toast.remove();
  });
}

export function openModal({
  title = '',
  subtitle = '',
  iconName = '',
  size = '',
  content = '',
  footer = '',
  dismissible = true,
  className = '',
  onMount = null,
  onClose = null,
  initialFocus = null
} = {}) {
  const previousFocus = document.activeElement;
  const layer = document.createElement('div');
  layer.className = 'modal-layer';
  const iconMarkup = iconName
    ? `<div class="modal-head-icon">${icon(iconName, '', 19)}</div>`
    : '';
  layer.innerHTML = `
    <div class="modal-backdrop" data-modal-backdrop></div>
    <section class="modal-panel ${size} ${className}" role="dialog" aria-modal="true" aria-label="${escapeHTML(title || '对话框')}" tabindex="-1">
      <button class="icon-btn modal-close" type="button" data-modal-close aria-label="关闭">${icon('x', '', 17)}</button>
      <header class="modal-head">
        <div>
          ${iconMarkup}
          ${title ? `<h2 class="modal-title">${escapeHTML(title)}</h2>` : ''}
          ${subtitle ? `<p class="modal-sub">${subtitle}</p>` : ''}
        </div>
      </header>
      <div class="modal-body">${content}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </section>
  `;
  const panel = layer.querySelector('.modal-panel');
  const body = layer.querySelector('.modal-body');
  const footerEl = layer.querySelector('.modal-foot');
  const titleEl = panel.querySelector('.modal-title');
  const subtitleEl = panel.querySelector('.modal-sub');
  let closed = false;
  let resolveClose = null;
  const closePromise = new Promise((resolve) => { resolveClose = resolve; });

  const handleKeydown = (event) => {
    if (modalStack[modalStack.length - 1]?.layer !== layer) return;
    if (event.key === 'Escape' && dismissible) {
      event.preventDefault();
      handle.close(undefined);
      return;
    }
    if (event.key === 'Tab') {
      const focusable = Array.from(panel.querySelectorAll(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'
      )).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!focusable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const handle = {
    layer,
    panel,
    body,
    footer: footerEl,
    close(result) {
      if (closed) return;
      closed = true;
      if (modalStack.find((item) => item.layer === layer)) {
        const index = modalStack.findIndex((item) => item.layer === layer);
        modalStack.splice(index, 1);
      }
      document.removeEventListener('keydown', handleKeydown);
      panel.classList.add('is-closing');
      layer.querySelector('.modal-backdrop')?.classList.add('is-closing');
      if (!modalStack.length) document.body.classList.remove('modal-open');
      setTimeout(() => {
        layer.remove();
        if (previousFocus && typeof previousFocus.focus === 'function' && previousFocus.isConnected) previousFocus.focus();
      }, 170);
      resolveClose(result);
      if (typeof onClose === 'function') {
        try { onClose(result); } catch (error) { console.warn('[LumaDesk] modal close handler failed:', error); }
      }
    },
    closePromise
  };

  panel.querySelectorAll('[data-modal-close]').forEach((button) => {
    button.addEventListener('click', () => handle.close(undefined));
  });
  if (dismissible) {
    layer.querySelector('[data-modal-backdrop]')?.addEventListener('click', () => handle.close(undefined));
  }
  layer.addEventListener('keydown', handleKeydown);

  document.getElementById('overlays')?.appendChild(layer) || document.body.appendChild(layer);
  document.body.classList.add('modal-open');
  modalStack.push(handle);

  try {
    if (typeof onMount === 'function') onMount(handle);
  } catch (error) {
    console.error('[LumaDesk] modal mount failed:', error);
  }

  requestAnimationFrame(() => {
    const target = initialFocus
      ? panel.querySelector(initialFocus)
      : panel.querySelector('input:not([type="hidden"]), textarea, select, [contenteditable="true"]') || panel.querySelector('.modal-close') || panel;
    if (target && typeof target.focus === 'function') target.focus();
  });

  return handle;
}

export function confirmDialog({
  title = '确认操作',
  message = '',
  confirmLabel = '确认',
  cancelLabel = '取消',
  danger = false,
  iconName = 'info',
  size = 'sm'
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const modal = openModal({
      title,
      size,
      iconName,
      content: `<p class="confirm-copy">${escapeHTML(message)}</p>`,
      footer: `
        <button type="button" class="btn" data-confirm-cancel>${escapeHTML(cancelLabel)}</button>
        <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-confirm-ok>${escapeHTML(confirmLabel)}</button>
      `,
      onClose(result) {
        if (!settled) {
          settled = true;
          resolve(Boolean(result));
        }
      }
    });
    modal.footer.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => modal.close(false));
    modal.footer.querySelector('[data-confirm-ok]')?.addEventListener('click', () => modal.close(true));
  });
}

export function setModalContent(handle, { title, subtitle, content, footer } = {}) {
  if (typeof title === 'string') {
    const titleEl = handle.panel.querySelector('.modal-title');
    if (titleEl) titleEl.textContent = title;
  }
  if (typeof subtitle === 'string') {
    const subtitleEl = handle.panel.querySelector('.modal-sub');
    if (subtitleEl) subtitleEl.textContent = subtitle;
  }
  if (typeof content === 'string') handle.body.innerHTML = content;
  if (typeof footer === 'string' && handle.footer) handle.footer.innerHTML = footer;
}

export function closeAllOverlays() {
  while (modalStack.length) modalStack[modalStack.length - 1].close(undefined);
}

export function emptyState({ iconName = 'leaf', title = '这里还很安静', text = '' } = {}) {
  return `
    <div class="empty-state">
      <div class="empty-icon">${icon(iconName, '', 22)}</div>
      <div class="empty-title">${escapeHTML(title)}</div>
      ${text ? `<div class="empty-text">${escapeHTML(text)}</div>` : ''}
    </div>
  `;
}
