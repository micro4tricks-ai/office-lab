import { _electron } from 'playwright/test'; import { createRequire } from 'node:module'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { desktop } from './app.mjs';
for (let i = 0; i < 3; i++) { const t = Date.now(); const app = await _electron.launch({ executablePath: createRequire(join(desktop, 'package.json'))('electron'), args: [desktop], cwd: desktop, env: { ...process.env, OFFICE_LAB_USER_DATA: mkdtempSync(join(tmpdir(), 'rz-')) } });
  const p = await app.firstWindow(); const t1 = Date.now() - t; await p.waitForURL(/\/ar\/$/, { timeout: 120000, waitUntil: 'commit' }); const t2 = Date.now() - t; await p.locator('.shelves[style]').waitFor({ timeout: 120000 }); const t3 = Date.now() - t;
  await p.waitForLoadState('load', { timeout: 120000 }); console.log('window', t1, 'address', t2, 'home ready', t3, 'load', Date.now() - t); await app.close(); }
