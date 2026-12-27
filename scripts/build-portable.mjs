import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const home = process.env.USERPROFILE || os.homedir();
const releaseRoot = path.join(root, 'release');
const target = path.join(releaseRoot, 'LumaDesk');

function firstExisting(candidates, label) {
  const found = candidates.filter(Boolean).find((candidate) => fs.existsSync(candidate));
  if (!found) {
    console.error(`找不到 ${label}。`);
    console.error('请设置环境变量 LUMA_ELECTRON_DIR 指向已解压的 Electron 运行时目录，或先运行 npm install electron。');
    process.exit(1);
  }
  return found;
}

const electronDir = firstExisting([
  process.env.LUMA_ELECTRON_DIR,
  path.join(root, 'node_modules', 'electron', 'dist'),
  path.join(home, '.dsh', 'electron')
], 'Electron 运行时');

const electronExe = [
  path.join(electronDir, 'electron.exe'),
  path.join(electronDir, 'electron')
].find((candidate) => fs.existsSync(candidate));

if (!electronExe) {
  console.error(`Electron 运行时目录里找不到 electron.exe：${electronDir}`);
  process.exit(1);
}

console.log(`Electron 运行时：${electronDir}`);
fs.mkdirSync(releaseRoot, { recursive: true });
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });

// 1. 复制 Electron 运行时，保留 Chromium 资源与语言包。
fs.cpSync(electronDir, target, { recursive: true });
fs.rmSync(path.join(target, 'resources', 'default_app.asar'), { force: true });

// 2. 用 LumaDesk 作为主程序名，替换原始 electron(.exe)。
const isWindows = process.platform === 'win32';
const exeName = isWindows ? 'LumaDesk.exe' : 'LumaDesk';
fs.rmSync(path.join(target, path.basename(electronExe)), { force: true });
fs.copyFileSync(electronExe, path.join(target, exeName));

const appIcon = path.join(root, 'assets', 'icon.ico');
if (fs.existsSync(appIcon)) {
  fs.copyFileSync(appIcon, path.join(target, 'icon.ico'));
}

// 3. 把 LumaDesk 源码放入 resources/app。
const appDir = path.join(target, 'resources', 'app');
fs.mkdirSync(appDir, { recursive: true });

const include = [
  'package.json',
  'index.html',
  'server.mjs',
  'assets',
  'electron',
  'src',
  'README.md'
];

for (const entry of include) {
  const from = path.join(root, entry);
  if (!fs.existsSync(from)) continue;
  fs.cpSync(from, path.join(appDir, entry), { recursive: true });
}

// 4. 写入启动器与可读的使用说明。
// 用批处理启动可以稳定地传入 Chromium 参数（并清掉开发终端里可能存在的 ELECTRON_RUN_AS_NODE）。
// 配置文件放在程序同级的 profile 目录，便携、可迁移。
const launcher = [
  '@echo off',
  'setlocal',
  'cd /d "%~dp0"',
  'set "ELECTRON_RUN_AS_NODE="',
  'set "NODE_OPTIONS="',
  'start "" "%~dp0LumaDesk.exe" --no-sandbox --user-data-dir="%~dp0profile"'
].join('\r\n');
fs.writeFileSync(path.join(target, 'Start LumaDesk.cmd'), launcher + '\r\n', 'utf8');

const readme = [
  'LumaDesk 栖光学习台',
  '',
  '推荐双击同目录的「Start LumaDesk.cmd」启动。',
  '在部分受限终端或精简环境中，直接运行 LumaDesk.exe 可能因 Chromium 沙箱无法启动；启动器会自动使用兼容参数。',
  '首次打开是空白工作台，不会预置任何学习记录；之后的数据都来自你的实际操作。',
  '数据默认保存在「文档/LumaDesk」，每日自动备份到 data.json 同级 backups 目录（保留最近 14 份）。',
  '浏览器配置保存在程序同级的 profile 目录；移动整个文件夹即可便携使用。',
  '也可以在设置中导出 / 导入 JSON 备份。',
  '专注空间为整窗沉浸模式：开始计时后倒计时会显示在场景中的笔记本屏幕上，计时卡与顶部栏自动淡出；移动鼠标或按空格可唤回，点击「工作台」返回。',
  '',
  '无需安装 Node.js，无需联网。'
].join('\r\n');

fs.writeFileSync(path.join(target, '使用说明.txt'), readme, 'utf8');

let bytes = 0;
function measure(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) measure(full);
    else bytes += fs.statSync(full).size;
  }
}
measure(target);
console.log(`打包完成：${target}`);
console.log(`体积：${(bytes / 1024 / 1024).toFixed(1)} MB`);
console.log(`启动文件：${path.join(target, exeName)}`);
