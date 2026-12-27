'use strict';

const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, Menu, Notification } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_ROOT = path.join(__dirname, '..');
const APP_NAME = 'LumaDesk';
const HIDDEN = Boolean(process.env.LUMA_TEST_HIDDEN);

if (process.env.LUMA_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', String(process.env.LUMA_DEBUG_PORT));
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'luma',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true
    }
  }
]);

let mainWindow = null;
let dataDir = '';
let dataFile = '';
let backupDir = '';
let lastBackupDay = '';

function pad(value) {
  return String(value).padStart(2, '0');
}

function localDayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function configurePaths() {
  if (process.env.LUMA_DATA_DIR) {
    dataDir = path.resolve(process.env.LUMA_DATA_DIR);
  } else {
    dataDir = path.join(app.getPath('documents'), APP_NAME);
  }
  dataFile = path.join(dataDir, 'data.json');
  backupDir = path.join(dataDir, 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  try {
    const latest = fs.readdirSync(backupDir)
      .filter((name) => name.startsWith('data-') && name.endsWith('.json'))
      .sort()
      .pop();
    lastBackupDay = latest ? latest.slice(5, 15) : '';
  } catch {
    lastBackupDay = '';
  }
}

function writeJsonAtomic(target, data) {
  const temp = `${target}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(temp, target);
}

function rotateBackup() {
  if (!fs.existsSync(dataFile)) return;
  const day = localDayKey();
  if (lastBackupDay === day) return;
  try {
    fs.copyFileSync(dataFile, path.join(backupDir, `data-${day}.json`));
    lastBackupDay = day;
    const backups = fs.readdirSync(backupDir)
      .filter((name) => /^data-\d{4}-\d{2}-\d{2}\.json$/.test(name))
      .sort();
    while (backups.length > 14) {
      const old = backups.shift();
      if (old) fs.rmSync(path.join(backupDir, old), { force: true });
    }
  } catch (error) {
    console.warn('[LumaDesk] backup skipped:', error.message);
  }
}

function registerProtocol() {
  protocol.handle('luma', async (request) => {
    try {
      const parsed = new URL(request.url);
      let rel = decodeURIComponent(parsed.pathname || '/');
      if (rel === '/' || rel === '') rel = '/index.html';
      const target = path.normalize(path.join(APP_ROOT, rel));
      const relative = path.relative(APP_ROOT, target);
      if (relative.startsWith('..') || path.isAbsolute(relative)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        return new Response('Not found', { status: 404 });
      }
      return net.fetch(pathToFileURL(target).toString());
    } catch (error) {
      console.error('[LumaDesk] protocol error:', error);
      return new Response('Internal error', { status: 500 });
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    frame: false,
    backgroundColor: '#17211c',
    title: 'LumaDesk',
    icon: path.join(APP_ROOT, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.once('ready-to-show', () => {
    if (!HIDDEN) mainWindow.show();
  });
  mainWindow.on('maximize', () => mainWindow.webContents.send('window:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window:maximized', false));
  mainWindow.on('enter-full-screen', () => mainWindow.webContents.send('window:fullscreen', true));
  mainWindow.on('leave-full-screen', () => mainWindow.webContents.send('window:fullscreen', false));
  mainWindow.on('closed', () => { mainWindow = null; });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('luma://app/')) event.preventDefault();
  });

  const startHash = process.env.LUMA_START_PAGE ? `#/${String(process.env.LUMA_START_PAGE).replace(/^#?\/?/, '')}` : '';
  mainWindow.loadURL(`luma://app/index.html${startHash}`);
}

function registerIpc() {
  ipcMain.handle('store:read', () => {
    if (!fs.existsSync(dataFile)) {
      return { data: null, path: dataFile, dir: dataDir };
    }
    try {
      const raw = fs.readFileSync(dataFile, 'utf8');
      return { data: JSON.parse(raw), path: dataFile, dir: dataDir };
    } catch (error) {
      console.error('[LumaDesk] read store failed:', error);
      return { data: null, path: dataFile, dir: dataDir, error: 'reading-failed' };
    }
  });

  ipcMain.handle('store:write', (_event, data) => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      rotateBackup();
      writeJsonAtomic(dataFile, data);
      return { ok: true, savedAt: Date.now(), path: dataFile };
    } catch (error) {
      console.error('[LumaDesk] write store failed:', error);
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('store:export', async (_event, data) => {
    const stamp = new Date();
    const day = localDayKey(stamp).replaceAll('-', '');
    const time = `${pad(stamp.getHours())}${pad(stamp.getMinutes())}`;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出 LumaDesk 备份',
      defaultPath: path.join(app.getPath('documents'), `LumaDesk-backup-${day}-${time}.json`),
      buttonLabel: '导出',
      filters: [{ name: 'JSON 备份', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    try {
      fs.writeFileSync(result.filePath, JSON.stringify(data, null, 2), 'utf8');
      return { ok: true, path: result.filePath };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('store:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入 LumaDesk 备份',
      buttonLabel: '导入',
      properties: ['openFile'],
      filters: [{ name: 'JSON 备份', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePaths?.length) return { ok: false, canceled: true };
    try {
      const raw = fs.readFileSync(result.filePaths[0], 'utf8');
      const data = JSON.parse(raw);
      return { ok: true, data, path: result.filePaths[0] };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('store:reveal', async () => {
    fs.mkdirSync(dataDir, { recursive: true });
    const error = await shell.openPath(dataDir);
    return { ok: !error, error };
  });

  ipcMain.handle('app:info', () => ({
    name: APP_NAME,
    version: app.getVersion(),
    electron: process.versions.electron,
    platform: process.platform,
    dataPath: dataFile,
    dataDir,
    backupDir
  }));

  const activeNotifications = new Set();
  ipcMain.handle('notify:show', (_event, payload = {}) => {
    if (!Notification.isSupported()) return { ok: false, error: 'not-supported' };
    const title = String(payload.title || APP_NAME).slice(0, 80);
    const body = String(payload.body || '').slice(0, 240);
    const notification = new Notification({ title, body, silent: Boolean(payload.silent) });
    activeNotifications.add(notification);
    notification.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });
    notification.on('close', () => activeNotifications.delete(notification));
    notification.show();
    return { ok: true };
  });

  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => mainWindow?.close());
  ipcMain.on('window:toggle-fullscreen', () => {
    if (!mainWindow) return;
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
  });
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setName(APP_NAME);
    if (process.platform === 'win32') app.setAppUserModelId('com.lumadesk.study');
    configurePaths();
    registerProtocol();
    registerIpc();
    Menu.setApplicationMenu(null);
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
