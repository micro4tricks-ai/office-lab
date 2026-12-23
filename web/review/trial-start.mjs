// Does a built program start and show Settings with the updates card? node review/trial-start.mjs <exe> <picture>
import { _electron } from 'playwright';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [exe, shot] = process.argv.slice(2);
const data = mkdtempSync(join(tmpdir(), 'office-lab-trial-'));
const app = await _electron.launch({ executablePath: exe, env: { ...process.env, OFFICE_LAB_USER_DATA: data, OFFICE_LAB_UPDATES: 'off' }, timeout: 120_000 });
const page = await app.firstWindow();
await page.waitForURL(/\/ar\//, { timeout: 120_000 });
await page.goto('app://office-lab/ar/settings/');
await page.getByTestId('update').waitFor();
console.log('update card:', await page.getByTestId('update').getAttribute('data-state'), '| models:', await page.locator('[data-testid^="model-"]').evaluateAll((e) => e.map((x) => `${x.dataset.testid}=${x.dataset.state}`).join(' ')), '| version', (await page.evaluate(async () => (await (await fetch('/api/update')).json()))).current);
if (shot) await page.screenshot({ path: shot, fullPage: true });
await app.close();
rmSync(data, { recursive: true, force: true, maxRetries: 5 });
