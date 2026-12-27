import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const candidates = [
  process.env.LUMA_ELECTRON_EXE,
  path.join(root, 'release', 'LumaDesk', 'LumaDesk.exe'),
  path.join(root, 'release', 'LumaDesk', 'electron.exe'),
  path.join(process.env.USERPROFILE || os.homedir(), '.dsh', 'electron', 'electron.exe')
].filter(Boolean);

let exe = candidates.find((candidate) => fs.existsSync(candidate));
if (!exe) {
  console.error('找不到 Electron 运行时。请先运行 npm run build，或设置 LUMA_ELECTRON_EXE。');
  process.exit(1);
}

const isPortable = exe.toLowerCase().endsWith('lumadesk.exe');
const args = isPortable ? [] : [root];
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(exe, args, { env, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
