/**
 * Opens the finished Windows app on a real Windows machine, plays a pretend game beside it, and looks in
 * the journal for the time. `node try-app.mjs <press-pause.exe> <pretend-game.exe>`
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

import { chromium } from 'playwright-core';

const [app, game] = process.argv.slice(2);
const shots = 'try-app';
mkdirSync(shots, { recursive: true });

const folder = join(process.env.TEMP, 'TryApp', 'steamapps', 'common', 'Pretend Game');
mkdirSync(folder, { recursive: true });
const path = join(folder, 'pretend.exe');
copyFileSync(game, path);

// A shorter wait than the app offers, so this takes a minute and not five.
const data = join(process.env.LOCALAPPDATA, 'com.toxictoucan.gamejournal.desktop');
mkdirSync(data, { recursive: true });
const rules = { wait: 18, looks: true };
const games = { [path.toLowerCase()]: { name: 'Pretend Game', isGame: true, rules, journalId: null } };
writeFileSync(join(data, 'games-on-this-pc.json'), JSON.stringify({ isOn: true, starts: true, games }));

async function open(isRetry = false, more = {}) {
  const child = spawn(app, {
    stdio: 'inherit',
    env: {
      ...process.env,
      ...more,
      RUST_BACKTRACE: '1',
      // Not read when this runs as administrator. windows.yml sets the same in the registry for that.
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9222',
    },
  });
  child.once('exit', (code) => console.log('The app closed with', code));
  let trouble;
  for (let attempt = 0; attempt < 80; attempt++) {
    await wait(500);
    try {
      const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
      // The cover of the lock is a page of its own, and has no address yet when it is new.
      const page = browser
        .contexts()[0]
        .pages()
        .find((one) => one.url().includes('tauri.localhost'));
      if (page) return { child, browser, page };
      await browser.close();
    } catch (error) {
      // It is still starting.
      trouble = error;
    }
  }
  screenshot('failed-desktop.png');
  // The window can be there while the port for this test isn't.
  console.log(
    execFileSync('netstat', ['-ano', '-p', 'tcp'])
      .toString()
      .match(/.*:9222.*/g) ?? 'Port 9222 is closed.',
  );
  if (!isRetry) {
    console.log('Trying once more.');
    child.kill();
    await wait(5000);
    return open(true, more);
  }
  console.log(execFileSync('tasklist', ['/fi', 'imagename eq msedgewebview2.exe']).toString());
  throw new Error('The app did not open.', { cause: trouble });
}

/** The whole screen, as the player sees it. */
const screenshot = (name) =>
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Add-Type -AssemblyName System.Windows.Forms, System.Drawing;
     $b = [System.Windows.Forms.SystemInformation]::VirtualScreen;
     $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height;
     [System.Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size);
     $i.Save('${join(process.cwd(), shots, name)}')`,
  ]);

/** Types into the window in front, such as the one that asks where a file should go. */
const sendKeys = (keys) =>
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${keys}')`,
  ]);

const goTo = async (page, name) => {
  await page.evaluate((to) => {
    history.pushState(null, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, name);
  await wait(1500);
};

/** A PDF of a few pages, made by hand. */
function pretendPdf(pages) {
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  const kids = [];
  for (let page = 1; page <= pages; page++) {
    const words = `BT /F1 32 Tf 60 700 Td (Page ${page} of the manual) Tj ET`;
    kids.push(`${parts.length + 1} 0 R`);
    parts.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${parts.length + 2} 0 R>>`,
      `<</Length ${words.length}>>stream\n${words}\nendstream`,
    );
  }
  parts[1] = `<</Type/Pages/Count ${pages}/Kids[${kids.join(' ')}]>>`;
  let file = '%PDF-1.4\n';
  const at = parts.map((part, index) => {
    const start = file.length;
    file += `${index + 1} 0 obj\n${part}\nendobj\n`;
    return start;
  });
  const list = at.map((start) => `${String(start).padStart(10, '0')} 00000 n \n`).join('');
  return `${file}xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${list}trailer<</Size ${parts.length + 1}/Root 1 0 R>>\nstartxref\n${file.length}\n%%EOF`;
}

/** A long made-up guide, as a website on this machine. */
const site = 'http://127.0.0.1:8123';
const long = 'Follow the wall until the lantern goes out, then wait for the bell. '.repeat(6);
createServer((_, answer) => {
  answer.setHeader('Content-Type', 'text/html');
  const parts = Array.from(
    { length: 60 },
    (_, part) =>
      `<h2 id="part-${part}">Part ${part}</h2><p>${part}. ${long}</p><ul><li>Light lamp ${part}</li></ul>`,
  );
  answer.end(
    `<!DOCTYPE html><title>Pretend walkthrough</title><h1>Pretend walkthrough</h1>${parts.join('')}`,
  );
}).listen(8123, '127.0.0.1');

let { child, browser, page } = await open();
page.on(
  'console',
  (message) =>
    message.type() === 'error' &&
    !/T heard words/.test(message.text()) &&
    console.log('page:', message.text()),
);
page.on('pageerror', (error) => console.log('page error:', error.message));
try {
  console.log(page.url(), 'isolated:', await page.evaluate(() => crossOriginIsolated));
  await page.getByText('Home', { exact: true }).first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => {
    window.said = [];
    window.__TAURI__.event.listen('play', ({ payload }) => window.said.push(payload));
  });
  await wait(3000);
  await page.screenshot({ path: join(shots, '1-home.png') });
  screenshot('2-desktop.png');

  await page.keyboard.press('Control+g');
  await wait(1200);
  await page.keyboard.type('Pretend Game');
  await page.keyboard.press('Control+s');
  await wait(2000);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(data, 'journal.db'), { readOnly: true });
  const gamePage = `/game/${db.prepare('select id from games').get().id}`;
  console.log('page', page.url());
  console.log('step: talk instead of typing');
  await goTo(page, `${gamePage}/write`);
  const microphone = page.getByRole('button', { name: /^Talk instead of typing/ }).last();
  await microphone.click();
  await page
    .getByRole('button', { name: /^Download, / })
    .last()
    .click();
  await page.getByText('Ready. Click a microphone and talk.').last().waitFor({ timeout: 180_000 });
  await microphone.click();
  const box = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('textarea, input')].map(({ value }) => value).join(' '),
    );
  for (let attempt = 0; attempt < 60 && !/ferryman/i.test(await box()); attempt++) await wait(500);
  await page.screenshot({ path: join(shots, '18-talking.png') });
  await page.getByRole('button', { name: 'Stop listening' }).last().click();
  await microphone.waitFor({ timeout: 30_000 });
  console.log('it heard:', await box());
  assert.match(await box(), /ferryman/i);
  await page.screenshot({ path: join(shots, '19-talked.png') });

  for (let round = 0; round < 30; round++) {
    await wait(500);
    await microphone.click();
    const stopIt = page.getByRole('button', { name: 'Stop listening' }).last();
    await wait(2500 + (round % 10) * 700);
    console.log('round', round, new Date().toISOString(), JSON.stringify((await box()).slice(-60)));
    const at = Date.now();
    await stopIt.click();
    const ok = await microphone.waitFor({ timeout: 45_000 }).then(
      () => true,
      () => false,
    );
    console.log('  ended', ok, Date.now() - at);
    if (!ok) break;
  }
} catch (error) {
  await page.screenshot({ path: join(shots, 'failed.png') }).catch(() => undefined);
  screenshot('failed-desktop.png');
  throw error;
} finally {
  child.kill();
}
process.exit(0);
