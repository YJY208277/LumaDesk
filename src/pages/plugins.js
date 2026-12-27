import { store } from '../store.js';
import { sound } from '../sound.js';
import { icon } from '../icons.js';
import { copyText, escapeHTML } from '../utils.js';
import { showToast } from '../ui.js';

const PERMISSION_OPTIONS = [
  { label: '本地存储', scope: 'storage.local', icon: 'save', desc: '仅读写这个插件自己的本地数据' },
  { label: '系统通知', scope: 'notify.system', icon: 'bell', desc: '在专注结束或任务到期时发出提醒' },
  { label: '读取待办', scope: 'tasks.read', icon: 'tasks', desc: '读取任务、子步骤与完成进度' },
  { label: '创建待办', scope: 'tasks.write', icon: 'plus', desc: '允许插件新建任务或子步骤' },
  { label: '读取笔记', scope: 'notes.read', icon: 'notes', desc: '读取笔记标题、标签与正文摘要' },
  { label: '读取定时器', scope: 'timer.read', icon: 'clock', desc: '跟随专注状态、剩余时间与计时模式' },
  { label: '读取专注统计', scope: 'stats.read', icon: 'trending', desc: '读取今日专注时长与连续签到天数' },
  { label: '自动主题同步', scope: 'theme.sync', icon: 'sun', desc: '跟随当前强调色与界面风格' }
];

const EXTENSIONS = [
  {
    key: 'focusMusic',
    name: '专注音乐面板',
    icon: 'music',
    desc: '在专注空间显示窗边电台、氛围声与音量控制。收起它以后，计时器仍然安静地工作。',
    hint: '场景 + 声音'
  },
  {
    key: 'paperGrain',
    name: '纸张质感',
    icon: 'leaf',
    desc: '为浅色页面铺一层很轻的纸纹，让长时间阅读少一点屏幕的冷硬感。',
    hint: '阅读舒适度'
  },
  {
    key: 'focusNotifications',
    name: '专注完成通知',
    icon: 'bell',
    desc: '倒计时结束时发送系统通知，切到别的窗口查资料时也不会错过。',
    hint: '系统级提醒'
  }
];

const SAMPLE_PLUGIN = {
  name: '专注音律',
  idea: '在专注开始时播放一段带呼吸感的低频白噪音，倒计时结束后用一点木质敲击声提醒；允许我在插件设置里调节音量和时长，并把每次使用记录在插件自己的数据里。',
  permissions: ['本地存储', '系统通知', '读取定时器', '自动主题同步']
};

let activeTab = 'modules';
let saveTimer = null;
let dirty = false;

function permissionFor(label) {
  return PERMISSION_OPTIONS.find((item) => item.label === label);
}

function normalizeLab(raw) {
  const lab = raw && typeof raw === 'object' ? raw : {};
  const permissions = Array.isArray(lab.permissions)
    ? [...new Set(lab.permissions.filter((item) => typeof item === 'string' && permissionFor(item)))]
    : ['本地存储', '系统通知'];
  return {
    name: typeof lab.name === 'string' ? lab.name : '',
    idea: typeof lab.idea === 'string' ? lab.idea : '',
    permissions
  };
}

function slugarize(title) {
  const slug = String(title || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'untitled';
}

function buildPrompt(lab) {
  const name = (lab.name || '').trim() || '未命名扩展';
  const idea = (lab.idea || '').trim() || '（还没有填写具体功能，请先帮我把想法拆成清晰、可实现的交互。）';
  const selected = lab.permissions.length
    ? lab.permissions.map(permissionFor).filter(Boolean)
    : [];
  const permissionText = selected.length
    ? selected.map((item) => `- ${item.scope}（${item.label}）：${item.desc}`).join('\n')
    : '- 不申请额外权限，只使用界面呈现所需的基础能力。';
  const scopeJson = JSON.stringify(selected.map((item) => item.scope));
  const slug = slugarize(name);

  return `你是一名资深的前端与桌面应用工程师。请为 LumaDesk 设计并实现一个名为「${name}」的扩展插件。

## 插件目标
${idea}

## 可申请权限（最小权限原则）
${permissionText}

## 技术约束
1. 只使用 HTML、CSS 和原生 JavaScript（ES Modules），不引入第三方依赖，不发起网络请求。
2. 插件至少包含 manifest.json、index.js、styles.css 三个文件。
3. manifest.json 记录 id、name、version、description、permissions、entry；index.js 导出 activate(context) 与 deactivate() 两个函数。
4. 所有数据只能保存在本地，不得读取未声明的数据，也不得绕过 context 提供的能力直接访问系统。
5. 视觉风格延续 LumaDesk：暖白纸张底色、深松绿侧栏、克制的强调色与 Noto Sans SC 字体；界面要能在 1100px 宽的窗口里正常使用。
6. 考虑空状态、异常输入与键盘可访问性；每个按钮都要有清楚的 aria-label。
7. 如果某个功能超出权限范围，请在输出中明确说明需要补充的权限或数据接口。

## manifest.json 参考结构
{
  "id": "luma-${slug}",
  "name": "${name.replaceAll('"', '\\"')}",
  "version": "0.1.0",
  "description": "用一句话说明这个插件为学习带来的帮助。",
  "permissions": ${scopeJson},
  "entry": "index.js"
}

## 输出要求
先给出三段式设计说明：目标、交互流程、数据存储方式。然后写出三个文件的完整代码，并在最后列出可以手动执行的测试清单。`;
}

function moduleCard(module, hidden) {
  const visible = !hidden;
  return `<article class="plugin-module-card${visible ? '' : ' is-disabled'}">
    <div class="plugin-module-icon">${icon(module.icon, '', 22)}</div>
    <div class="plugin-module-copy">
      <div class="plugin-module-head">
        <h3>${escapeHTML(module.name)}</h3>
        <span class="plugin-module-state">${visible ? '已启用' : '已隐藏'}</span>
      </div>
      <p>${escapeHTML(module.desc)}</p>
    </div>
    <button type="button" class="switch" role="switch" aria-checked="${visible}" aria-label="${visible ? '隐藏' : '显示'}${escapeHTML(module.name)}" data-module-toggle="${escapeHTML(module.key)}"></button>
  </article>`;
}

function extensionCard(extension, enabled) {
  return `<article class="plugin-extension-card${enabled ? '' : ' is-disabled'}">
    <div class="plugin-extension-top">
      <div class="plugin-extension-icon">${icon(extension.icon, '', 21)}</div>
      <button type="button" class="switch" role="switch" aria-checked="${enabled}" aria-label="${enabled ? '停用' : '启用'}${escapeHTML(extension.name)}" data-extension-toggle="${extension.key}"></button>
    </div>
    <div class="plugin-extension-hint">${icon('sparkles', '', 12)} ${escapeHTML(extension.hint)}</div>
    <h3>${escapeHTML(extension.name)}</h3>
    <p>${escapeHTML(extension.desc)}</p>
    <div class="plugin-extension-state"><span class="plugin-state-dot"></span>${enabled ? '已安装 · 运行中' : '已安装 · 已停用'}</div>
  </article>`;
}

function permissionsHtml(selected) {
  return PERMISSION_OPTIONS.map((permission) => {
    const checked = selected.includes(permission.label);
    return `<label class="perm-option${checked ? ' is-checked' : ''}">
      <input type="checkbox" value="${escapeHTML(permission.label)}" data-permission ${checked ? 'checked' : ''}>
      <span class="perm-check"><span>${icon('check', '', 12)}</span></span>
      <span class="perm-option-icon">${icon(permission.icon, '', 16)}</span>
      <span class="perm-option-copy">
        <strong>${escapeHTML(permission.label)}</strong>
        <small>${escapeHTML(permission.desc)}</small>
      </span>
    </label>`;
  }).join('');
}

function modulesTab(ctx) {
  const hidden = new Set(store.state.settings.hiddenModules || []);
  const modules = ctx.MODULES || [];
  const active = modules.filter((item) => !hidden.has(item.key)).length;
  return `<div class="plugin-panel">
    <div class="plugin-panel-bar">
      <div class="plugin-panel-note">${icon('info', '', 15)} <span>隐藏模块不会删除里面的数据；需要时再打开，原来的内容还在。当前显示 <strong>${active}</strong> / ${modules.length} 个模块。</span></div>
      <button type="button" class="btn subtle sm" id="plugin-show-all"${hidden.size ? '' : ' disabled'}>${icon('refresh', '', 14)} 全部显示</button>
    </div>
    <div class="plugin-module-grid">${modules.map((module) => moduleCard(module, hidden.has(module.key))).join('')}</div>
  </div>`;
}

function extensionsTab() {
  const extensions = store.state.settings.extensions || {};
  return `<div class="plugin-panel">
    <div class="plugin-ribbon">
      <div class="plugin-ribbon-icon">${icon('sparkles', '', 22)}</div>
      <div class="plugin-ribbon-copy">
        <span class="plugin-ribbon-kicker">Light extensions</span>
        <h2>轻量扩展，按需开启</h2>
        <p>这三枚扩展已经随应用安装好，不需要联网下载。它们只在本地运行，可以随时打开或关掉。</p>
      </div>
      <span class="plugin-ribbon-badge">${icon('plugins', '', 14)} 已安装 ${EXTENSIONS.length}</span>
    </div>
    <div class="plugin-extension-grid">${EXTENSIONS.map((extension) => extensionCard(extension, extensions[extension.key] !== false)).join('')}</div>
    <div class="plugin-tip-card">
      <div class="plugin-tip-icon">${icon('code', '', 19)}</div>
      <div>
        <h3>想做一个只属于你的扩展？</h3>
        <p>到「AI Agent 插件工坊」写清楚想要的功能和需要的权限，生成一份可以直接交给 AI 的规格提示词。</p>
      </div>
      <button type="button" class="btn secondary sm" data-plugin-tab="lab">${icon('sparkles', '', 14)} 去工坊</button>
    </div>
  </div>`;
}

function labTab() {
  const lab = normalizeLab(store.state.pluginLab);
  return `<div class="plugin-panel plugin-workshop">
    <div class="plugin-builder">
      <div class="plugin-step-head">
        <span class="plugin-step-index">01</span>
        <div>
          <h2>先告诉 Agent，你想做什么</h2>
          <p>像给同事写需求一样，把场景、动作和自己的偏好说清楚。</p>
        </div>
      </div>

      <div class="plugin-builder-fields">
        <label class="plugin-field">
          <span class="plugin-field-label">组件名称 <em>可选</em></span>
          <input class="input plugin-name-input" id="plugin-name" type="text" maxlength="40" value="${escapeHTML(lab.name)}" placeholder="例如：专注音律">
        </label>
        <label class="plugin-field">
          <span class="plugin-field-label">它想解决什么问题？</span>
          <textarea class="textarea plugin-idea-input" id="plugin-idea" rows="5" maxlength="600" placeholder="描述它出现的时机、要做的事，以及你希望它长成什么样…">${escapeHTML(lab.idea)}</textarea>
        </label>
      </div>

      <div class="plugin-builder-presets">
        <button type="button" class="btn subtle sm" id="plugin-sample">${icon('sparkles', '', 14)} 填入示例</button>
        <button type="button" class="btn subtle sm" id="plugin-clear">清空草稿</button>
        <span class="plugin-save-state" id="plugin-save-state">草稿会自动保存在本地</span>
      </div>

      <div class="plugin-permission-head">
        <div>
          <span class="plugin-field-label">授权它使用哪些能力？</span>
          <p>遵循最小权限原则，只勾选真正需要的部分。</p>
        </div>
        <span class="plugin-permission-count"><strong id="plugin-perm-count">${lab.permissions.length}</strong> 项已授权</span>
      </div>
      <div class="plugin-permission-grid" id="plugin-permissions">
        ${permissionsHtml(lab.permissions)}
      </div>
    </div>

    <div class="plugin-preview-panel">
      <div class="plugin-preview-head">
        <div>
          <span class="plugin-preview-kicker">${icon('code', '', 14)} Prompt preview</span>
          <h2>Agent 提示词预览</h2>
        </div>
        <button type="button" class="btn subtle sm" id="plugin-copy-prompt">${icon('copy', '', 14)} 复制提示词</button>
      </div>
      <div class="plugin-preview-frame">
        <div class="plugin-preview-toolbar">
          <span class="plugin-preview-dots"><i></i><i></i><i></i></span>
          <span>prompt.md</span>
          <span class="plugin-preview-tag">本地生成</span>
        </div>
        <pre class="plugin-prompt" id="plugin-prompt" tabindex="0"></pre>
      </div>
      <p class="plugin-preview-note">${icon('info', '', 14)} 提示词会随输入实时更新。这里生成的是设计规格，不会自动执行或安装外部代码。</p>
    </div>
  </div>`;
}

function renderPage(ctx) {
  const active = activeTab;
  const panels = {
    modules: modulesTab(ctx),
    extensions: extensionsTab(),
    lab: labTab()
  };
  return `<div class="page plugins-page">
    <div class="page-head">
      <div class="page-head-main">
        <div class="page-kicker">${icon('plugins', '', 14)} Plugins & AI workshop</div>
        <h1 class="page-title">插件中心与 AI 扩展工坊</h1>
        <p class="page-sub">把不需要的模块暂时收起来，把想要的新能力写成一份清晰的构想。工作台应该长成你顺手的样子。</p>
      </div>
      <div class="page-head-actions">
        <button type="button" class="btn primary" data-plugin-tab="lab">${icon('sparkles', '', 15)} 打开 AI 工坊</button>
      </div>
    </div>

    <div class="plugin-tabs-bar">
      <div class="segmented plugin-tabs" role="tablist" aria-label="插件中心分区">
        <button type="button" role="tab" aria-selected="${active === 'modules'}" class="${active === 'modules' ? 'is-active' : ''}" data-plugin-tab="modules">${icon('panel', '', 14)} 内置模块 <span class="plugin-tab-count">${(ctx.MODULES || []).length}</span></button>
        <button type="button" role="tab" aria-selected="${active === 'extensions'}" class="${active === 'extensions' ? 'is-active' : ''}" data-plugin-tab="extensions">${icon('plugins', '', 14)} 扩展插件 <span class="plugin-tab-count">${EXTENSIONS.length}</span></button>
        <button type="button" role="tab" aria-selected="${active === 'lab'}" class="${active === 'lab' ? 'is-active' : ''}" data-plugin-tab="lab">${icon('sparkles', '', 14)} AI Agent 插件工坊</button>
      </div>
      <span class="plugin-tabs-note">${icon('leaf', '', 13)} 所有改动即时保存在本地</span>
    </div>

    ${panels[active] || panels.modules}
  </div>`;
}

function setLab(root, patch) {
  const current = normalizeLab(store.state.pluginLab);
  const next = { ...current, ...patch };
  store.state.pluginLab = next;
  dirty = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    store.save();
    dirty = false;
    const state = root.querySelector('#plugin-save-state');
    if (state) state.textContent = '草稿已保存';
  }, 380);
  return next;
}

function updateLabUI(root) {
  const lab = normalizeLab(store.state.pluginLab);
  const prompt = root.querySelector('#plugin-prompt');
  if (prompt) prompt.textContent = buildPrompt(lab);
  const count = root.querySelector('#plugin-perm-count');
  if (count) count.textContent = String(lab.permissions.length);
  root.querySelectorAll('[data-permission]').forEach((input) => {
    input.closest('.perm-option')?.classList.toggle('is-checked', input.checked);
  });
}

export default {
  render(ctx) {
    return renderPage(ctx);
  },

  mount(root, ctx) {
    updateLabUI(root);
    const stateNote = root.querySelector('#plugin-save-state');

    root.addEventListener('click', async (event) => {
      const tabButton = event.target.closest('[data-plugin-tab]');
      if (tabButton) {
        const tab = tabButton.dataset.pluginTab;
        if (!['modules', 'extensions', 'lab'].includes(tab)) return;
        activeTab = tab;
        ctx.navigate('plugins');
        return;
      }

      const moduleToggle = event.target.closest('[data-module-toggle]');
      if (moduleToggle) {
        const key = moduleToggle.dataset.moduleToggle;
        const hidden = new Set(store.state.settings.hiddenModules || []);
        if (hidden.has(key)) hidden.delete(key);
        else hidden.add(key);
        store.state.settings.hiddenModules = [...hidden];
        store.save();
        ctx.navigate('plugins');
        return;
      }

      if (event.target.closest('#plugin-show-all')) {
        store.state.settings.hiddenModules = [];
        store.save();
        showToast('已恢复全部内置模块');
        ctx.navigate('plugins');
        return;
      }

      const extensionToggle = event.target.closest('[data-extension-toggle]');
      if (extensionToggle) {
        const key = extensionToggle.dataset.extensionToggle;
        const extension = EXTENSIONS.find((item) => item.key === key);
        const extensions = { ...(store.state.settings.extensions || {}) };
        const next = extensions[key] === false;
        extensions[key] = next;
        store.state.settings.extensions = extensions;
        if (key === 'focusMusic' && !next) {
          try { sound.pause(); } catch { /* audio is optional */ }
        }
        store.save();
        if (key === 'paperGrain' || key === 'focusMusic') ctx.applyAppearance?.();
        showToast(`${extension?.name || '扩展'}已${next ? '开启' : '关闭'}`);
        ctx.navigate('plugins');
        return;
      }

      if (event.target.closest('#plugin-sample')) {
        setLab(root, SAMPLE_PLUGIN);
        root.querySelector('#plugin-name').value = SAMPLE_PLUGIN.name;
        root.querySelector('#plugin-idea').value = SAMPLE_PLUGIN.idea;
        root.querySelectorAll('[data-permission]').forEach((input) => {
          input.checked = SAMPLE_PLUGIN.permissions.includes(input.value);
        });
        updateLabUI(root);
        if (stateNote) stateNote.textContent = '示例已填入，可直接修改';
        return;
      }

      if (event.target.closest('#plugin-clear')) {
        setLab(root, { name: '', idea: '', permissions: ['本地存储', '系统通知'] });
        root.querySelector('#plugin-name').value = '';
        root.querySelector('#plugin-idea').value = '';
        root.querySelectorAll('[data-permission]').forEach((input) => {
          input.checked = ['本地存储', '系统通知'].includes(input.value);
        });
        updateLabUI(root);
        if (stateNote) stateNote.textContent = '草稿已清空';
        return;
      }

      if (event.target.closest('#plugin-copy-prompt')) {
        const prompt = root.querySelector('#plugin-prompt')?.textContent || '';
        if (!prompt) return;
        try {
          await copyText(prompt);
          showToast('提示词已复制，去交给你的 AI 吧');
        } catch (error) {
          showToast(error?.message || '复制失败，请手动选中文本复制', { type: 'error' });
        }
      }
    });

    root.addEventListener('input', (event) => {
      const target = event.target;
      if (target.id === 'plugin-name') {
        setLab(root, { name: target.value });
        updateLabUI(root);
      } else if (target.id === 'plugin-idea') {
        setLab(root, { idea: target.value });
        updateLabUI(root);
      }
    });

    root.addEventListener('change', (event) => {
      const target = event.target;
      if (target.matches?.('[data-permission]')) {
        const permissions = Array.from(root.querySelectorAll('[data-permission]:checked')).map((input) => input.value);
        setLab(root, { permissions });
        updateLabUI(root);
      }
    });

    return () => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      if (dirty) {
        store.save();
        dirty = false;
      }
    };
  }
};
