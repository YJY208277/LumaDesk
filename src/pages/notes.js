import { store } from '../store.js';
import { icon } from '../icons.js';
import {
  dateKey, escapeHTML, formatDateCN, nowISO, relativeTime, sanitizeHTML, stripHTML, truncate, uid
} from '../utils.js';
import { confirmDialog, openModal, showToast } from '../ui.js';

let searchQuery = '';

function safeTitle(note) {
  return note.title?.trim() || '未命名笔记';
}

function noteFolders() {
  const state = store.state;
  const set = new Set(state.notes.map((note) => note.folder || '未分类'));
  return Array.from(set);
}

function filteredNotes() {
  const state = store.state;
  const folder = state.ui.notesFolder || '全部';
  const list = state.notes.filter((note) => {
    if (folder === '全部') return true;
    if (folder === '收藏') return note.favorite;
    return (note.folder || '未分类') === folder;
  });
  return list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

function extractHeadings(html) {
  const container = document.createElement('div');
  container.innerHTML = html || '';
  return Array.from(container.querySelectorAll('h1, h2, h3'))
    .map((heading) => ({ level: Number(heading.tagName.slice(1)), text: heading.textContent.trim() }))
    .filter((heading) => heading.text);
}

function wordCount(html) {
  return stripHTML(html || '').length;
}

function outlineHtml(headings) {
  if (!headings.length) {
    return `<div class="outline-empty">${icon('list', '', 16)}<span>写下标题后，这里会自动生成大纲</span></div>`;
  }
  return headings.map((heading, index) => `<button type="button" class="outline-item level-${heading.level}" data-outline-index="${index}">${escapeHTML(heading.text)}</button>`).join('');
}

function tagsHtml(note) {
  if (!note.tags?.length) return '<span class="note-tags-empty">还没有标签</span>';
  return note.tags.map((tag) => `<span class="note-tag"># ${escapeHTML(tag)}<button type="button" data-remove-tag="${escapeHTML(tag)}" aria-label="移除标签 ${escapeHTML(tag)}">${icon('x', '', 11)}</button></span>`).join('');
}

function folderOptions(note) {
  const folders = noteFolders();
  if (note.folder && !folders.includes(note.folder)) folders.push(note.folder);
  return folders.map((folder) => `<option value="${escapeHTML(folder)}"${(note.folder || '未分类') === folder ? ' selected' : ''}>${escapeHTML(folder)}</option>`).join('');
}

function bindFolderCreation(ctx, note, select, currentFolder) {
  const modal = openModal({
    title: '新建文件夹',
    subtitle: '给这一类笔记一个名字。',
    iconName: 'folder',
    size: 'sm',
    content: `<div class="field"><label for="new-folder-name">文件夹名称</label><input class="input" id="new-folder-name" type="text" maxlength="20" placeholder="例如：课程资料"></div>`,
    footer: '<button type="button" class="btn" data-cancel-folder>取消</button><button type="button" class="btn primary" data-create-folder>创建文件夹</button>',
    onMount(handle) {
      const input = handle.body.querySelector('#new-folder-name');
      const submit = () => {
        const name = String(input?.value || '').trim().replace(/[\\/:*?"<>|]/g, '');
        if (!name) {
          showToast('先写一个文件夹名称', { type: 'warn' });
          input?.focus();
          return;
        }
        note.folder = name;
        note.updatedAt = nowISO();
        store.state.ui.notesFolder = name;
        store.save();
        handle.close();
        showToast(`已创建文件夹「${name}」`);
        ctx.navigate('notes');
      };
      handle.footer.querySelector('[data-cancel-folder]')?.addEventListener('click', () => {
        select.value = currentFolder;
        handle.close();
      });
      handle.footer.querySelector('[data-create-folder]')?.addEventListener('click', submit);
      input?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          submit();
        }
      });
    }
  });
  return modal;
}

export default {
  render() {
    const state = store.state;
    const folders = noteFolders();
    const activeFolder = state.ui.notesFolder === '收藏' || folders.includes(state.ui.notesFolder) || state.ui.notesFolder === '全部'
      ? state.ui.notesFolder
      : '全部';
    const listed = filteredNotes();
    const allCount = state.notes.length;
    const favoriteCount = state.notes.filter((note) => note.favorite).length;
    const openNote = state.notes.find((note) => note.id === state.ui.openNoteId) || null;
    const headings = openNote ? extractHeadings(openNote.html) : [];

    return `
      <div class="page notes-page">
        <div class="page-head">
          <div class="page-head-main">
            <div class="page-kicker">${icon('notes', '', 14)} Knowledge studio</div>
            <h1 class="page-title">把读过的东西，慢慢写下来</h1>
            <p class="page-sub">收藏、整理、重写。笔记不是搬运，是把外部知识变成自己的过程。</p>
          </div>
          <div class="page-head-actions">
            <button type="button" class="btn primary" id="note-new-btn">${icon('plus', '', 15)} 新建笔记</button>
          </div>
        </div>

        <div class="notes-workspace">
          <aside class="card notes-folders" aria-label="笔记文件夹">
            <div class="notes-panel-title">${icon('folder', '', 16)} 笔记空间</div>
            <div class="notes-folder-list">
              <button type="button" class="notes-folder-item${activeFolder === '全部' ? ' is-active' : ''}" data-note-folder="全部">
                <span>${icon('notes', '', 15)} 全部笔记</span><em>${allCount}</em>
              </button>
              <button type="button" class="notes-folder-item${activeFolder === '收藏' ? ' is-active' : ''}" data-note-folder="收藏">
                <span>${icon('star', '', 15)} 我的收藏</span><em>${favoriteCount}</em>
              </button>
              <div class="notes-folder-sep"></div>
              ${folders.map((folder) => {
                const count = state.notes.filter((note) => (note.folder || '未分类') === folder).length;
                return `<button type="button" class="notes-folder-item${activeFolder === folder ? ' is-active' : ''}" data-note-folder="${escapeHTML(folder)}">
                  <span>${icon('folder', '', 15)} ${escapeHTML(folder)}</span><em>${count}</em>
                </button>`;
              }).join('')}
            </div>
            <div class="notes-folder-foot">
              <div class="notes-storage-note">${icon('save', '', 14)} 自动保存在本机</div>
              <div class="notes-count-summary">共 ${allCount} 篇 · ${folders.length} 个文件夹</div>
            </div>
          </aside>

          <section class="card notes-list-panel" aria-label="笔记列表">
            <div class="notes-list-head">
              <div class="notes-panel-title">${icon('list', '', 16)} <span>${escapeHTML(activeFolder === '全部' ? '全部笔记' : activeFolder === '收藏' ? '我的收藏' : activeFolder)}</span></div>
              <button type="button" class="icon-btn sm" id="note-new-icon" title="新建笔记" aria-label="新建笔记">${icon('plus', '', 16)}</button>
            </div>
            <div class="search-box notes-search">
              ${icon('search', '', 15)}
              <input class="input" id="note-search" type="search" placeholder="搜索标题、标签或正文…" value="${escapeHTML(searchQuery)}" aria-label="搜索笔记">
            </div>
            <div class="notes-card-list" id="notes-card-list">
              ${listed.map((note) => {
                const preview = truncate(stripHTML(note.html), 58) || '还没有正文，点开写点什么吧。';
                return `<button type="button" class="note-card${openNote?.id === note.id ? ' is-active' : ''}" data-note-id="${escapeHTML(note.id)}" data-note-search="${escapeHTML(`${note.title} ${note.tags.join(' ')} ${preview}`.toLowerCase())}">
                  <div class="note-card-top"><span class="note-card-title">${escapeHTML(safeTitle(note))}</span>${note.favorite ? `<span class="note-card-star">${icon('star', '', 12)}</span>` : ''}</div>
                  <div class="note-card-preview">${escapeHTML(preview)}</div>
                  <div class="note-card-meta">
                    <span class="chip neutral">${escapeHTML(note.folder || '未分类')}</span>
                    <span class="note-card-date">${escapeHTML(relativeTime(note.updatedAt))}</span>
                  </div>
                  ${note.tags?.length ? `<div class="note-card-tags">${note.tags.slice(0, 3).map((tag) => `<span>#${escapeHTML(tag)}</span>`).join('')}</div>` : ''}
                </button>`;
              }).join('')}
            </div>
            <div class="empty-state note-list-empty" id="note-list-empty"${listed.length ? ' hidden' : ''}>
              <div class="empty-icon">${icon(listed.length ? 'search' : 'notes', '', 22)}</div>
              <div class="empty-title">${listed.length ? '这个文件夹还是空的' : '没有找到匹配的笔记'}</div>
              <div class="empty-text">${listed.length ? '新建一条笔记，给这里留下第一行字。' : '换一个关键词，或者看看其他文件夹。'}</div>
            </div>
          </section>

          <section class="card note-editor-panel" aria-label="笔记编辑器">
            ${openNote
              ? `<div class="note-editor-head">
                  <div class="note-title-row">
                    <input class="note-title-input" id="note-title-input" type="text" maxlength="120" placeholder="给这条笔记起个名字…" value="${escapeHTML(openNote.title || '')}">
                    <button type="button" class="icon-btn padded note-favorite${openNote.favorite ? ' is-favorite' : ''}" id="note-favorite" title="${openNote.favorite ? '取消收藏' : '收藏笔记'}" aria-label="${openNote.favorite ? '取消收藏' : '收藏笔记'}">${icon('star', '', 17)}</button>
                    <button type="button" class="icon-btn padded note-delete" id="note-delete" title="删除笔记" aria-label="删除笔记">${icon('trash', '', 16)}</button>
                  </div>
                  <div class="note-editor-meta">
                    <label class="note-folder-select">${icon('folder', '', 14)}
                      <select id="note-folder-select" aria-label="笔记文件夹">${folderOptions(openNote)}<option value="__new__">＋ 新建文件夹…</option></select>
                    </label>
                    <span class="note-meta-dot"></span>
                    <span>${icon('clock', '', 13)} ${escapeHTML(formatDateCN(openNote.updatedAt, { year: true }))}</span>
                    <span class="note-meta-dot"></span>
                    <span id="note-word-count">${wordCount(openNote.html)} 字</span>
                    <span class="note-save-status" id="note-save-status">${icon('check', '', 13)} 已保存</span>
                  </div>
                </div>
                <div class="note-toolbar" id="note-toolbar" role="toolbar" aria-label="编辑工具栏">
                  <button type="button" class="toolbar-btn" data-note-cmd="formatBlock" data-note-value="H2" title="二级标题">H2</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="formatBlock" data-note-value="H3" title="三级标题">H3</button>
                  <span class="toolbar-sep"></span>
                  <button type="button" class="toolbar-btn bold" data-note-cmd="bold" title="加粗">B</button>
                  <button type="button" class="toolbar-btn italic" data-note-cmd="italic" title="斜体">I</button>
                  <button type="button" class="toolbar-btn underline" data-note-cmd="underline" title="下划线">U</button>
                  <span class="toolbar-sep"></span>
                  <button type="button" class="toolbar-btn" data-note-cmd="insertUnorderedList" title="无序列表">${icon('list', '', 15)}</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="insertOrderedList" title="有序列表">${icon('listOrdered', '', 15)}</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="insertHTML" data-note-value="<ul data-type=&quot;checklist&quot;><li data-checked=&quot;false&quot;>待办事项</li></ul>" title="待办清单">${icon('checkbox', '', 15)}</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="formatBlock" data-note-value="BLOCKQUOTE" title="引用">${icon('quote', '', 15)}</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="formatBlock" data-note-value="PRE" title="代码块">${icon('code', '', 15)}</button>
                  <span class="toolbar-sep"></span>
                  <button type="button" class="toolbar-btn" data-note-cmd="insertHTML" data-note-value="<hr><p><br></p>" title="分割线">${icon('minus', '', 15)}</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="undo" title="撤销">${icon('undo', '', 15)}</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="redo" title="重做">${icon('redo', '', 15)}</button>
                  <button type="button" class="toolbar-btn" data-note-cmd="removeFormat" title="清除格式">清除</button>
                </div>
                <div class="note-editor-body">
                  <div class="note-editor" id="note-editor" contenteditable="true" spellcheck="true" data-placeholder="从第一句话开始吧。可以写标题、列表、引用，也可以只写下一个还没想明白的问题…">${sanitizeHTML(openNote.html || '')}</div>
                  <aside class="note-outline">
                    <div class="outline-title">${icon('list', '', 14)} 大纲</div>
                    <div class="outline-list" id="outline-list">${outlineHtml(headings)}</div>
                    <div class="outline-tags">
                      <div class="outline-title">${icon('tag', '', 14)} 标签</div>
                      <div class="note-tags-list" id="note-tags-list">${tagsHtml(openNote)}</div>
                      <input class="input note-tag-input" id="note-tag-input" type="text" maxlength="18" placeholder="输入标签，回车添加">
                    </div>
                  </aside>
                </div>`
              : `<div class="note-editor-empty">
                  <div class="note-empty-art">${icon('notes', '', 34)}</div>
                  <h2>选一条笔记，或者写一条新的</h2>
                  <p>知识不是收集来的，是一笔一画写出来的。</p>
                  <button type="button" class="btn primary" id="note-empty-new">${icon('plus', '', 15)} 新建第一条笔记</button>
                </div>`}
          </section>
        </div>
      </div>
    `;
  },

  mount(root, ctx) {
    const state = store.state;
    const openNote = state.notes.find((note) => note.id === state.ui.openNoteId);
    const titleInput = root.querySelector('#note-title-input');
    const editor = root.querySelector('#note-editor');
    const toolbar = root.querySelector('#note-toolbar');
    const saveStatus = root.querySelector('#note-save-status');
    const wordEl = root.querySelector('#note-word-count');
    const outlineList = root.querySelector('#outline-list');
    const tagInput = root.querySelector('#note-tag-input');
    const noteList = root.querySelector('#notes-card-list');
    const listEmpty = root.querySelector('#note-list-empty');
    const searchInput = root.querySelector('#note-search');
    let saveTimer = null;

    const updateOutline = () => {
      if (!editor || !outlineList) return;
      const headings = Array.from(editor.querySelectorAll('h1, h2, h3'))
        .map((heading) => ({ level: Number(heading.tagName.slice(1)), text: heading.textContent.trim() }))
        .filter((heading) => heading.text);
      outlineList.innerHTML = outlineHtml(headings);
    };

    const updateWordCount = () => {
      if (!editor || !wordEl) return;
      wordEl.textContent = `${stripHTML(editor.innerHTML).length} 字`;
    };

    const flushEditor = () => {
      if (!openNote || !editor) return;
      openNote.title = titleInput ? titleInput.value.trim() : openNote.title;
      openNote.html = sanitizeHTML(editor.innerHTML);
      openNote.updatedAt = nowISO();
      store.save();
      if (saveStatus) {
        saveStatus.innerHTML = `${icon('check', '', 13)} 已保存`;
        saveStatus.classList.remove('is-saving');
      }
      const card = root.querySelector(`.note-card[data-note-id="${CSS.escape(openNote.id)}"]`);
      if (card) {
        const titleEl = card.querySelector('.note-card-title');
        const previewEl = card.querySelector('.note-card-preview');
        if (titleEl) titleEl.textContent = safeTitle(openNote);
        if (previewEl) previewEl.textContent = truncate(stripHTML(openNote.html), 58) || '还没有正文，点开写点什么吧。';
      }
    };

    const scheduleSave = () => {
      if (!openNote) return;
      if (saveStatus) {
        saveStatus.innerHTML = '保存中…';
        saveStatus.classList.add('is-saving');
      }
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flushEditor, 550);
    };

    const applyNoteSearch = () => {
      const needle = searchQuery.trim().toLowerCase();
      const cards = Array.from(root.querySelectorAll('.note-card'));
      let visible = 0;
      cards.forEach((card) => {
        const haystack = card.dataset.noteSearch || '';
        const show = !needle || haystack.includes(needle);
        card.hidden = !show;
        if (show) visible += 1;
      });
      if (listEmpty) {
        listEmpty.hidden = visible > 0;
        const emptyTitle = listEmpty.querySelector('.empty-title');
        const emptyText = listEmpty.querySelector('.empty-text');
        if (visible === 0 && cards.length === 0) {
          if (emptyTitle) emptyTitle.textContent = '这个文件夹还是空的';
          if (emptyText) emptyText.textContent = '新建一条笔记，给这里留下第一行字。';
        } else if (visible === 0) {
          if (emptyTitle) emptyTitle.textContent = '没有找到匹配的笔记';
          if (emptyText) emptyText.textContent = '换一个关键词，或者看看其他文件夹。';
        }
      }
    };

    searchInput?.addEventListener('input', () => {
      searchQuery = searchInput.value;
      applyNoteSearch();
    });

    if (toolbar && editor) {
      toolbar.addEventListener('mousedown', (event) => {
        if (event.target.closest('[data-note-cmd]')) event.preventDefault();
      });
      toolbar.addEventListener('click', (event) => {
        const button = event.target.closest('[data-note-cmd]');
        if (!button) return;
        const command = button.dataset.noteCmd;
        const value = button.dataset.noteValue || '';
        editor.focus();
        document.execCommand('styleWithCSS', false, false);
        if (command === 'insertHTML') document.execCommand('insertHTML', false, value);
        else document.execCommand(command, false, value);
        updateOutline();
        updateWordCount();
        scheduleSave();
      });
    }

    editor?.addEventListener('input', () => {
      updateWordCount();
      updateOutline();
      scheduleSave();
    });

    editor?.addEventListener('paste', (event) => {
      event.preventDefault();
      const text = event.clipboardData?.getData('text/plain') || '';
      document.execCommand('insertText', false, text);
    });

    editor?.addEventListener('click', (event) => {
      const item = event.target.closest('li[data-checked]');
      if (!item) return;
      const rect = item.getBoundingClientRect();
      if (event.clientX - rect.left <= 28) {
        event.preventDefault();
        item.dataset.checked = item.dataset.checked === 'true' ? 'false' : 'true';
        scheduleSave();
      }
    });

    titleInput?.addEventListener('input', () => scheduleSave());
    titleInput?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        editor?.focus();
      }
    });

    root.addEventListener('click', async (event) => {
      const newButton = event.target.closest('#note-new-btn, #note-new-icon, #note-empty-new');
      if (newButton) {
        const currentFolder = store.state.ui.notesFolder;
        const folder = currentFolder && !['全部', '收藏'].includes(currentFolder) ? currentFolder : '未分类';
        const note = {
          id: uid('note'),
          folder,
          title: '',
          tags: [],
          favorite: false,
          createdAt: nowISO(),
          updatedAt: nowISO(),
          html: '<p><br></p>'
        };
        store.state.notes.unshift(note);
        store.state.ui.openNoteId = note.id;
        store.state.ui.notesFolder = '全部';
        searchQuery = '';
        store.save();
        showToast('新建了一条笔记');
        ctx.navigate('notes');
        return;
      }
      const folderButton = event.target.closest('[data-note-folder]');
      if (folderButton) {
        flushEditor();
        const folder = folderButton.dataset.noteFolder;
        store.state.ui.notesFolder = folder;
        const current = store.state.notes.find((note) => note.id === store.state.ui.openNoteId);
        const inFolder = current && (folder === '全部' || (folder === '收藏' ? current.favorite : (current.folder || '未分类') === folder));
        if (!inFolder) {
          const list = store.state.notes
            .filter((note) => folder === '全部' || (folder === '收藏' ? note.favorite : (note.folder || '未分类') === folder))
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
          store.state.ui.openNoteId = list[0]?.id || null;
        }
        store.save();
        ctx.navigate('notes');
        return;
      }
      const noteCard = event.target.closest('.note-card');
      if (noteCard) {
        flushEditor();
        store.state.ui.openNoteId = noteCard.dataset.noteId;
        store.save();
        ctx.navigate('notes');
        return;
      }
      if (event.target.closest('#note-favorite')) {
        flushEditor();
        openNote.favorite = !openNote.favorite;
        store.save();
        showToast(openNote.favorite ? '已加入收藏' : '已取消收藏', { type: 'info' });
        ctx.navigate('notes');
        return;
      }
      if (event.target.closest('#note-delete')) {
        if (!openNote) return;
        flushEditor();
        const ok = await confirmDialog({
          title: '删除这条笔记？',
          message: `「${safeTitle(openNote)}」删除后无法恢复，确定要继续吗？`,
          confirmLabel: '删除笔记',
          danger: true,
          iconName: 'trash'
        });
        if (!ok) return;
        const folder = store.state.ui.notesFolder || '全部';
        const remaining = store.state.notes
          .filter((note) => note.id !== openNote.id)
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        store.state.notes = remaining;
        const next = remaining.find((note) => folder === '全部' || (folder === '收藏' ? note.favorite : (note.folder || '未分类') === folder)) || remaining[0] || null;
        store.state.ui.openNoteId = next?.id || null;
        store.save();
        showToast('笔记已删除', { type: 'info' });
        ctx.navigate('notes');
        return;
      }
      const outlineButton = event.target.closest('[data-outline-index]');
      if (outlineButton && editor) {
        const headings = editor.querySelectorAll('h1, h2, h3');
        const target = headings[Number(outlineButton.dataset.outlineIndex)];
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const removeTag = event.target.closest('[data-remove-tag]');
      if (removeTag && openNote) {
        flushEditor();
        openNote.tags = openNote.tags.filter((tag) => tag !== removeTag.dataset.removeTag);
        openNote.updatedAt = nowISO();
        store.save();
        ctx.navigate('notes');
        return;
      }
    });

    root.querySelector('#note-folder-select')?.addEventListener('change', (event) => {
      if (!openNote) return;
      flushEditor();
      const select = event.target;
      const value = select.value;
      if (value === '__new__') {
        bindFolderCreation(ctx, openNote, select, openNote.folder || '未分类');
        return;
      }
      openNote.folder = value;
      openNote.updatedAt = nowISO();
      store.state.ui.notesFolder = value;
      store.save();
      ctx.navigate('notes');
    });

    tagInput?.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (!openNote) return;
      const tag = tagInput.value.trim().replace(/^#/, '').slice(0, 16);
      if (!tag) return;
      if (!openNote.tags.includes(tag)) {
        if (openNote.tags.length >= 8) {
          showToast('一篇文章最多添加 8 个标签', { type: 'warn' });
          return;
        }
        flushEditor();
        openNote.tags.push(tag);
        openNote.updatedAt = nowISO();
        store.save();
        ctx.navigate('notes');
      } else {
        showToast('这个标签已经加过了', { type: 'info' });
        tagInput.value = '';
      }
    });

    applyNoteSearch();

    return () => {
      clearTimeout(saveTimer);
      flushEditor();
    };
  }
};
