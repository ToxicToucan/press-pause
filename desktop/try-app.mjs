/**
 * Opens the finished Windows app on a real Windows machine, plays a pretend game beside it, and looks in
 * the journal for the time. `node try-app.mjs <press-pause.exe> <pretend-game.exe>`
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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

async function open(isRetry = false) {
  const child = spawn(app, {
    stdio: 'inherit',
    env: {
      ...process.env,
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
      const page = browser.contexts()[0].pages()[0];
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
    return open(true);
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

let { child, browser, page } = await open();
page.on('console', (message) => message.type() === 'error' && console.log('page:', message.text()));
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

  const playing = spawn(path, ['scene:34', 'still:34']);
  const closed = new Promise((done) => playing.once('exit', done));
  await wait(30_000);
  const during = await page.evaluate(() => window.said.at(-1));
  console.log('in the cutscene:', JSON.stringify(during));
  assert.equal(during.phase.is, 'playing');
  assert.ok(during.game.journalId, 'it is in the journal');
  await closed;
  await wait(2500);

  const heard = await page.evaluate(() => window.said);
  const paused = heard.find(({ phase }) => phase?.is === 'paused');
  assert.ok(paused, 'the still menu pauses it');
  console.log('paused:', JSON.stringify(paused));

  // Its page came up by itself, and the journal is a real file.
  assert.equal(new URL(page.url()).pathname, `/game/${during.game.journalId}`);
  assert.ok(statSync(join(data, 'journal.db')).size > 0);
  assert.ok(statSync(join(data, 'copies')).isDirectory());

  await goTo(page, '/timer');
  await page.getByText('Left out this session').first().waitFor({ timeout: 10_000 });
  await page.screenshot({ path: join(shots, '3-timer.png'), fullPage: true });
  await goTo(page, `/game/${during.game.journalId}`);
  const clock = page.getByRole('button', { name: /This session \d/ }).first();
  await clock.waitFor({ timeout: 10_000 });
  await page.screenshot({ path: join(shots, '4-game.png') });
  const words = await clock.getAttribute('aria-label');
  console.log(words);
  const [, minutes, seconds] = words.match(/0:(\d\d):(\d\d)/);
  const time = Number(minutes) * 60 + Number(seconds);
  assert.ok(time >= 28 && time <= 46, `the time without the still part, not ${time} s`);

  console.log('step: a window as large as the screen');
  const width = () => page.evaluate(() => innerWidth);
  const before = await width();
  await page.keyboard.press('F11');
  await wait(1500);
  console.log('F11:', before, 'to', await width());
  assert.ok((await width()) > before);
  await page.keyboard.press('F11');
  await wait(1500);

  console.log('step: save a backup with the window of Windows');
  const backup = join(process.env.TEMP, 'TryApp', 'kept.json');
  await goTo(page, '/backup');
  await page.getByRole('button', { name: 'Save backup file' }).click();
  await wait(3000);
  screenshot('5-save.png');
  // A ~ would press Enter.
  sendKeys(`^a${backup.replaceAll('~', '{~}')}{ENTER}`);
  await wait(3000);
  await page.getByText('Today', { exact: true }).first().waitFor({ timeout: 10_000 });
  assert.ok(readFileSync(backup, 'utf8').includes('Pretend Game'));

  console.log('step: add a game with the keys, then go back to the backup');
  await goTo(page, '/');
  await page.keyboard.press('Control+g');
  await wait(1200);
  await page.keyboard.type('Added after the backup');
  await page.keyboard.press('Control+s');
  await wait(2000);
  await goTo(page, '/backup');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose a backup file' }).last().click(),
  ]);
  await chooser.setFiles(backup);
  await page.getByRole('heading', { name: 'Restore this backup?' }).waitFor({ timeout: 10_000 });
  await page.screenshot({ path: join(shots, '6-restore.png') });
  await page.getByRole('button', { name: 'Replace my journal' }).click();
  await page.getByText('Backup restored').first().waitFor({ timeout: 10_000 });
  console.log('beside the journal:', readdirSync(data).join(', '));

  await wait(6000);
  await browser.close();
  child.kill();
  await wait(3000);
  ({ child, browser, page } = await open());
  await page.getByText('Pretend Game').first().waitFor({ timeout: 30_000 });
  assert.equal(await page.getByText('Added after the backup').count(), 0);
  console.log('It is still there after a restart.');
  await goTo(page, '/backup');
  await page.screenshot({ path: join(shots, '7-backup.png'), fullPage: true });
  console.log('step: start the game with Play');
  await page.evaluate(() => {
    window.said = [];
    window.__TAURI__.event.listen('play', ({ payload }) => window.said.push(payload));
  });
  await goTo(page, `/game/${during.game.journalId}`);
  await page.screenshot({ path: join(shots, '9-play.png') });
  await page
    .getByRole('button', { name: /^Play Pretend Game/ })
    .first()
    .click();
  await wait(8000);
  const started = await page.evaluate(() => window.said.at(-1));
  assert.equal(started.game?.key, path.toLowerCase());
  assert.equal(started.phase?.is, 'playing');
  await wait(10_000);

  await goTo(page, '/keys');
  await page.screenshot({ path: join(shots, '8-keys.png') });
} catch (error) {
  await page.screenshot({ path: join(shots, 'failed.png') }).catch(() => undefined);
  screenshot('failed-desktop.png');
  throw error;
} finally {
  child.kill();
}
process.exit(0);
