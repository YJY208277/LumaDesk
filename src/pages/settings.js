import { store } from '../store.js';
import { timer } from '../timer.js';
import { sound } from '../sound.js';
import { icon } from '../icons.js';
import { ACCENTS, WALLPAPERS } from '../seed.js';
import { confirmDialog, showToast } from '../ui.js';
import { clamp, dateKey, downloadText, escapeHTML } from '../utils.js';

const NUMBER_LIMITS = {
  focusMinutes: [1, 240],
  shortBreak: [1, 60],
  longBreak: [1, 120],
  dailyGoalMinutes: [10, 720]
};

const SECTION_LINKS = [
  { id: 'appearance', label: '外观与场景', icon: 'sun' },
  { id: 'focus', label: '专注节奏', icon: 'focus' },
  { id: 'sound', label: '声音与提醒', icon: 'music' },
  { id: 'data', label: '数据与备份', icon: 'download' },
  { id: 'about', label: '关于 LumaDesk', icon: 'info' }
];

function numberField(key, label, desc, unit = '分钟') {
  const [min, max] = NUMBER_LIMITS[key];
  const value = store.state.settings[key];
  return `<label class="settings-field">
    <span class="settings-field-label">${escapeHTML(label)}</span>
    <span class="settings-number">
      <input class="input" id="settings-${key}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${value}" data-setting-number="${key}" data-min="${min}" data-max="${max}">
      <span>${escapeHTML(unit)}</span>
    </span>
    <small>${escapeHTML(desc)}</small>
  </label>`;
}

function switchRow(key, title, desc, iconName, checked) {
  return `<div class="settings-switch-row">
    <div class="settings-switch-copy">
      <span class="settings-switch-icon">${icon(iconName, '', 17)}</span>
      <div>
        <strong>${escapeHTML(title)}</strong>
        <small>${escapeHTML(desc)}</small>
      </div>
    </div>
    <button type="button" class="switch" role="switch" aria-checked="${checked}" aria-label="${escapeHTML(title)}" data-setting-toggle="${key}"></button>
  </div>`;
}

function appearanceSection(settings) {
  return `<section class="settings-section" id="settings-appearance">
    <div class="settings-section-head">
      <span class="settings-kicker">Appearance</span>
      <h2>外观与场景</h2>
      <p>选一种让你坐得住的主色，再为专注空间挑一个喜欢的场景。</p>
    </div>

    <div class="settings-card">
      <div class="settings-card-head">
        <div>
          <h3>界面强调色</h3>
          <p>它会出现在按钮、进度条和细小的选中状态里。</p>
        </div>
      </div>
      <div class="accent-grid">
        ${ACCENTS.map((accent) => {
          const active = accent.id === settings.accent;
          return `<button type="button" class="accent-option${active ? ' is-active' : ''}" data-settings-accent="${accent.id}" aria-pressed="${active}">
            <span class="accent-dots"><i style="background:${accent.accent}"></i><i style="background:${accent.deep}"></i><i style="background:${accent.soft}"></i></span>
            <span class="accent-copy"><strong>${escapeHTML(accent.name)}</strong><small>${escapeHTML(accent.accent)}</small></span>
            <span class="accent-check">${active ? icon('check', '', 13) : ''}</span>
          </button>`;
        }).join('')}
      </div>
    </div>

    <div class="settings-card">
      <div class="settings-card-head">
        <div>
          <h3>专注场景</h3>
          <p>为一整段专注时刻，挑一个让你愿意坐下来的场景。</p>
        </div>
      </div>
      <div class="wallpaper-grid">
        ${WALLPAPERS.map((wallpaper) => {
          const active = wallpaper.id === settings.wallpaper;
          return `<button type="button" class="wallpaper-option${active ? ' is-active' : ''}" data-settings-wallpaper="${wallpaper.id}" aria-pressed="${active}">
            <span class="wallpaper-thumb" style="--thumb:url('${new URL(wallpaper.src, document.baseURI).href}')"></span>
            <span class="wallpaper-copy"><strong>${escapeHTML(wallpaper.name)}</strong><small>${escapeHTML(wallpaper.desc)}</small></span>
            <span class="wallpaper-check">${active ? icon('check', '', 13) : ''}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="settings-hint">${icon('info', '', 14)} 也可以进入「专注空间」后，在右上角一键换场景。</div>
    </div>
  </section>`;
}

function focusSection(settings) {
  return `<section class="settings-section" id="settings-focus">
    <div class="settings-section-head">
      <span class="settings-kicker">Focus rhythm</span>
      <h2>专注节奏</h2>
      <p>不追求更长的计时，只让每一段专注更符合你今天的精力。</p>
    </div>

    <div class="settings-card">
      <div class="settings-card-head">
        <div>
          <h3>番茄钟与每日目标</h3>
          <p>空闲中的计时器会立刻采用新时长；正在进行的一段不会被打断。</p>
        </div>
      </div>
      <div class="settings-form-grid">
        ${numberField('focusMinutes', '专注时长', '一段专注番茄钟的长度')}
        ${numberField('shortBreak', '短休', '两次专注之间的小休息')}
        ${numberField('longBreak', '长休', '每四段专注后的一次深呼吸')}
        ${numberField('dailyGoalMinutes', '每日目标', '首页完成度按这个目标计算')}
      </div>
      <div class="settings-hint">${icon('leaf', '', 14)} 刚开始时，20 分钟专注 + 5 分钟休息，通常比一开始就排两个小时更容易坚持。</div>
    </div>
  </section>`;
}

function soundSection(settings) {
  const volume = Number(settings.sound?.volume ?? 0.72);
  const extensions = settings.extensions || {};
  return `<section class="settings-section" id="settings-sound">
    <div class="settings-section-head">
      <span class="settings-kicker">Sound & reminders</span>
      <h2>声音与提醒</h2>
      <p>声音只用来提示和陪伴，不需要的时候可以全部关掉。</p>
    </div>

    <div class="settings-card settings-switch-list">
      ${switchRow('chime', '完成时轻响一声', '专注或休息结束时播放一个很轻的提示音。', 'bell', Boolean(settings.chime))}
      ${switchRow('focusNotifications', '专注完成通知', '切到别的窗口查资料时，也能在系统通知里看到提醒。', 'bell', extensions.focusNotifications !== false)}
    </div>

    <div class="settings-card">
      <div class="settings-volume-row">
        <div class="settings-volume-head">
          <div>
            <h3>专注音乐音量</h3>
            <p>音乐与环境声由应用在本地实时合成，不需要联网。</p>
          </div>
          <span class="settings-volume-value"><strong id="settings-volume-value">${Math.round(volume * 100)}</strong><small>%</small></span>
        </div>
        <input class="range" id="settings-volume" type="range" min="0" max="1" step="0.01" value="${volume}" aria-label="专注音乐音量">
        <div class="settings-volume-scale"><span>静音</span><span>适中</span><span>饱满</span></div>
      </div>
    </div>
  </section>`;
}

function dataSection() {
  return `<section class="settings-section" id="settings-data">
    <div class="settings-section-head">
      <span class="settings-kicker">Local data</span>
      <h2>数据与备份</h2>
      <p>你的笔记、任务和每一段专注都只保存在这台电脑上。偶尔备份一次，会更安心。</p>
    </div>

    <div class="settings-card">
      <div class="settings-data-head">
        <div class="settings-data-copy">
          <h3>本地数据文件</h3>
          <p>桌面版会实时把数据写入一个 JSON 文件；浏览器预览使用 localStorage。</p>
        </div>
        <span class="settings-data-badge">${icon('leaf', '', 14)} 仅本机</span>
      </div>
      <div class="data-path-box">
        <div class="data-path-copy">
          <span class="data-path-label">${icon('folder', '', 14)} 数据位置</span>
          <code id="settings-data-path">正在读取…</code>
        </div>
        <button type="button" class="btn subtle sm" id="settings-reveal">${icon('external', '', 14)} 打开文件夹</button>
      </div>
      <div class="settings-data-actions">
        <button type="button" class="btn secondary" data-settings-export>${icon('download', '', 15)} 导出备份</button>
        <button type="button" class="btn secondary" data-settings-import>${icon('upload', '', 15)} 导入备份</button>
        <button type="button" class="btn subtle danger-soft" id="settings-reset">${icon('refresh', '', 15)} 清空所有数据</button>
      </div>
      <div class="settings-hint">${icon('save', '', 14)} 桌面版每天会保留自动快照（最多 14 份）；导出的 JSON 可以放进 U 盘或网盘。</div>
    </div>
  </section>`;
}

function aboutSection() {
  return `<section class="settings-section" id="settings-about">
    <div class="settings-section-head">
      <span class="settings-kicker">About</span>
      <h2>关于 LumaDesk</h2>
      <p>一间开在书桌上的小房间，把专注、记录和计划放在一起。</p>
    </div>

    <div class="settings-card about-card">
      <div class="about-brand">
        <img class="about-brand-icon" src="./assets/icon.png" alt="LumaDesk 图标">
        <div class="about-brand-copy">
          <h3>LumaDesk <span>栖光学习台</span></h3>
          <p>把窗外的风景、手边的热茶和今天最重要的一小步，收进同一张安静的书桌。</p>
          <div class="about-meta">
            <span>${icon('info', '', 13)} 版本 <strong id="settings-app-version">1.0.0</strong></span>
            <span>${icon('code', '', 13)} <span id="settings-runtime">浏览器预览</span></span>
            <span>${icon('leaf', '', 13)} 本地优先 · 离线可用</span>
          </div>
        </div>
      </div>
      <div class="shortcut-list">
        <div class="shortcut-title">${icon('sparkles', '', 14)} 常用快捷键</div>
        <div class="shortcut-row"><span>打开命令面板与全局搜索</span><span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span></div>
        <div class="shortcut-row"><span>专注空间里开始 / 暂停计时</span><span class="shortcut-keys"><kbd>Space</kbd></span></div>
        <div class="shortcut-row"><span>闪卡复习时翻面</span><span class="shortcut-keys"><kbd>Space</kbd></span></div>
        <div class="shortcut-row"><span>闪卡复习时评分</span><span class="shortcut-keys"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd></span></div>
      </div>
    </div>
  </section>`;
}

function renderPage() {
  const settings = store.state.settings;
  const profile = store.state.profile;
  return `<div class="page settings-page">
    <div class="page-head">
      <div class="page-head-main">
        <div class="page-kicker">${icon('settings', '', 14)} Settings & backup</div>
        <h1 class="page-title">让这间书房，更合你的心意</h1>
        <p class="page-sub">颜色、节奏和声音都可以慢慢调。所有内容只保存在本机，不登录，也不同步。</p>
      </div>
      <div class="page-head-actions">
        <button type="button" class="btn secondary" data-settings-export>${icon('download', '', 15)} 导出备份</button>
      </div>
    </div>

    <div class="settings-workspace">
      <aside class="settings-side">
        <div class="settings-side-card">
          <div class="settings-profile">
            <span class="settings-avatar">${escapeHTML(profile.monogram || '瑜')}</span>
            <div class="settings-profile-copy">
              <strong>${escapeHTML(profile.name || '学习者')}</strong>
              <span>${escapeHTML(profile.tagline || '')}</span>
            </div>
          </div>
          <nav class="settings-nav" aria-label="设置分区">
            ${SECTION_LINKS.map((item, index) => `<button type="button" class="settings-nav-btn${index === 0 ? ' is-active' : ''}" data-settings-jump="${item.id}">${icon(item.icon, '', 16)} <span>${item.label}</span></button>`).join('')}
          </nav>
          <div class="settings-side-foot">
            <span class="settings-local-badge">${icon('leaf', '', 13)} 本地优先</span>
            <p>“慢一点，也是在前进。”</p>
          </div>
        </div>
      </aside>

      <div class="settings-main">
        ${appearanceSection(settings)}
        ${focusSection(settings)}
        ${soundSection(settings)}
        ${dataSection()}
        ${aboutSection()}
      </div>
    </div>
  </div>`;
}

async function exportBackup() {
  if (window.lumaDesktop?.exportStore) {
    try {
      const result = await window.lumaDesktop.exportStore(store.state);
      if (result?.ok) showToast(`备份已导出${result.path ? `：${result.path}` : ''}`, { duration: 3600 });
      else if (!result?.canceled) showToast(result?.error || '导出失败', { type: 'error' });
    } catch (error) {
      showToast(error?.message || '导出失败', { type: 'error' });
    }
    return;
  }
  try {
    downloadText(`LumaDesk-backup-${dateKey()}.json`, JSON.stringify(store.state, null, 2));
    showToast('备份文件已下载');
  } catch (error) {
    showToast(error?.message || '导出失败', { type: 'error' });
  }
}

async function pickWebBackup() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    const finish = (value) => {
      input.remove();
      resolve(value);
    };
    input.addEventListener('change', () => finish(input.files?.[0] || null), { once: true });
    input.addEventListener('cancel', () => finish(null), { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

async function importBackup(ctx) {
  let data = null;
  if (window.lumaDesktop?.importStore) {
    try {
      const result = await window.lumaDesktop.importStore();
      if (result?.canceled) return;
      if (!result?.ok) {
        showToast(result?.error || '导入失败', { type: 'error' });
        return;
      }
      data = result.data;
    } catch (error) {
      showToast(error?.message || '导入失败', { type: 'error' });
      return;
    }
  } else {
    const file = await pickWebBackup();
    if (!file) return;
    try {
      data = JSON.parse(await file.text());
    } catch {
      showToast('这个文件不是有效的 JSON 备份', { type: 'error' });
      return;
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    showToast('备份文件格式不正确', { type: 'error' });
    return;
  }
  const ok = await confirmDialog({
    title: '导入这份备份？',
    message: '导入后，当前的笔记、任务、设置和专注记录会被备份内容替换。如果还不确定，可以先导出一份当前数据。',
    confirmLabel: '导入并替换',
    danger: true,
    iconName: 'upload'
  });
  if (!ok) return;
  store.replace(data);
  showToast('备份已导入，正在刷新界面…');
  ctx.navigate('settings');
}

export default {
  render() {
    return renderPage();
  },

  mount(root, ctx) {
    const state = store.state;
    const pathEl = root.querySelector('#settings-data-path');
    const revealBtn = root.querySelector('#settings-reveal');

    if (window.lumaDesktop?.appInfo) {
      window.lumaDesktop.appInfo().then((info) => {
        if (pathEl) pathEl.textContent = info?.dataPath || '桌面版本地数据文件';
        const versionEl = root.querySelector('#settings-app-version');
        if (versionEl && info?.version) versionEl.textContent = info.version;
        const runtimeEl = root.querySelector('#settings-runtime');
        if (runtimeEl) runtimeEl.textContent = info?.electron ? `Electron ${info.electron}` : '桌面版';
      }).catch(() => {
        if (pathEl) pathEl.textContent = '桌面版本地数据文件';
      });
    } else if (pathEl) {
      pathEl.textContent = '浏览器本地存储（localStorage）';
      if (revealBtn) revealBtn.hidden = true;
    }

    root.addEventListener('click', async (event) => {
      const jump = event.target.closest('[data-settings-jump]');
      if (jump) {
        const id = jump.dataset.settingsJump;
        root.querySelector(`#settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        root.querySelectorAll('[data-settings-jump]').forEach((button) => {
          button.classList.toggle('is-active', button === jump);
        });
        return;
      }

      const accentButton = event.target.closest('[data-settings-accent]');
      if (accentButton) {
        const id = accentButton.dataset.settingsAccent;
        if (!ACCENTS.some((item) => item.id === id)) return;
        store.state.settings.accent = id;
        store.save();
        ctx.applyAppearance?.();
        root.querySelectorAll('[data-settings-accent]').forEach((button) => {
          const active = button.dataset.settingsAccent === id;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-pressed', String(active));
          const check = button.querySelector('.accent-check');
          if (check) check.innerHTML = active ? icon('check', '', 13) : '';
        });
        return;
      }

      const wallpaperButton = event.target.closest('[data-settings-wallpaper]');
      if (wallpaperButton) {
        const id = wallpaperButton.dataset.settingsWallpaper;
        const wallpaper = WALLPAPERS.find((item) => item.id === id);
        if (!wallpaper) return;
        store.state.settings.wallpaper = id;
        store.save();
        ctx.applyAppearance?.();
        root.querySelectorAll('[data-settings-wallpaper]').forEach((button) => {
          const active = button.dataset.settingsWallpaper === id;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-pressed', String(active));
          const check = button.querySelector('.wallpaper-check');
          if (check) check.innerHTML = active ? icon('check', '', 13) : '';
        });
        showToast(`专注场景已切换为「${wallpaper.name}」`);
        return;
      }

      const toggle = event.target.closest('[data-setting-toggle]');
      if (toggle) {
        const key = toggle.dataset.settingToggle;
        let next = false;
        if (key === 'chime') {
          store.state.settings.chime = !store.state.settings.chime;
          next = store.state.settings.chime;
        } else if (key === 'focusNotifications') {
          if (!store.state.settings.extensions) store.state.settings.extensions = {};
          store.state.settings.extensions.focusNotifications = store.state.settings.extensions.focusNotifications === false;
          next = store.state.settings.extensions.focusNotifications;
          if (next && !window.lumaDesktop && 'Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission().catch(() => {});
          }
        }
        toggle.setAttribute('aria-checked', String(next));
        store.save();
        if (key === 'chime' && next) sound.chime().catch(() => {});
        showToast(key === 'chime'
          ? `完成提示音已${next ? '开启' : '关闭'}`
          : `专注完成通知已${next ? '开启' : '关闭'}`);
        return;
      }

      if (event.target.closest('[data-settings-export]')) {
        await exportBackup();
        return;
      }

      if (event.target.closest('[data-settings-import]')) {
        await importBackup(ctx);
        return;
      }

      if (event.target.closest('#settings-reveal')) {
        if (window.lumaDesktop?.revealData) {
          try {
            const result = await window.lumaDesktop.revealData();
            if (result && result.ok === false && result.error) showToast(result.error, { type: 'error' });
          } catch (error) {
            showToast(error?.message || '无法打开数据文件夹', { type: 'error' });
          }
        } else {
          showToast('浏览器预览模式使用 localStorage，不需要打开文件夹', { type: 'info' });
        }
        return;
      }

      if (event.target.closest('#settings-reset')) {
        const ok = await confirmDialog({
          title: '清空所有数据？',
          message: '这会删除你的笔记、任务、专注记录、签到、倒数日、闪卡、习惯和设置，并回到空白状态。建议先导出一份备份。这个操作无法撤销。',
          confirmLabel: '清空并重置',
          danger: true,
          iconName: 'refresh'
        });
        if (!ok) return;
        store.reset();
        showToast('已清空所有数据，正在刷新界面…');
        ctx.navigate('settings');
      }
    });

    root.addEventListener('change', (event) => {
      const input = event.target.closest?.('[data-setting-number]');
      if (input) {
        const key = input.dataset.settingNumber;
        const limits = NUMBER_LIMITS[key];
        if (!limits) return;
        const [min, max] = limits;
        const value = clamp(Math.round(Number(input.value) || store.state.settings[key] || min), min, max);
        store.state.settings[key] = value;
        input.value = String(value);
        let appliedNow = false;
        const current = store.state.timer;
        if (current.status === 'idle' && current.mode !== 'counter') {
          current.durationSec = timer.durationForMode(current.mode);
          current.remainingSec = current.durationSec;
          timer.syncFromStore();
          appliedNow = true;
        }
        store.save();
        showToast(appliedNow ? '新的专注节奏已生效' : '设置已保存，正在进行的这一段结束后生效');
        return;
      }
      if (event.target.id === 'settings-volume') {
        store.save();
      }
    });

    root.addEventListener('input', (event) => {
      if (event.target.id !== 'settings-volume') return;
      const value = clamp(Number(event.target.value), 0, 1);
      store.state.settings.sound.volume = value;
      sound.setVolume(value);
      const label = root.querySelector('#settings-volume-value');
      if (label) label.textContent = String(Math.round(value * 100));
    });
  }
};
