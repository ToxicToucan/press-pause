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

  console.log('step: a manual as a PDF');
  const gamePage = `/game/${during.game.journalId}`;
  const manual = join(process.env.TEMP, 'TryApp', 'manual.pdf');
  writeFileSync(manual, pretendPdf(5));
  await goTo(page, `${gamePage}/link?kind=manual`);
  const [pdfChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Pick a PDF' }).last().click(),
  ]);
  await pdfChooser.setFiles(manual);
  await page.getByText('Picked', { exact: true }).last().waitFor({ timeout: 10_000 });
  await page.keyboard.press('Control+s');
  await wait(2500);
  console.log('guides:', readdirSync(join(data, 'guides')).join(', '));
  assert.equal(readdirSync(join(data, 'guides')).length, 1);
  await goTo(page, gamePage);
  const openFull = () =>
    page
      .getByRole('button', { name: /^Full page, / })
      .last()
      .click();
  await openFull();
  await page.getByRole('button', { name: 'Page 1 of 5' }).last().waitFor({ timeout: 15_000 });
  await page
    .getByLabel('Pages of the PDF')
    .last()
    .evaluate((box) => box.scrollTo(0, box.scrollHeight * 0.5));
  await page.getByRole('button', { name: 'Page 3 of 5' }).last().waitFor({ timeout: 5000 });
  await wait(1000);
  await page.screenshot({ path: join(shots, '10-pdf.png') });

  console.log('step: a website inside the window');
  await goTo(page, `${gamePage}/link?kind=guide`);
  await page.getByLabel('Link', { exact: true }).last().fill(`${site}/walkthrough`);
  await page.keyboard.press('Control+s');
  await wait(2500);
  await goTo(page, gamePage);
  await page
    .getByRole('button', { name: /^More \(1\)/ })
    .last()
    .click();
  await page
    .getByRole('button', { name: /^127\.0\.0\.1/ })
    .last()
    .click();
  await openFull();
  /** The website is a page of its own beside the journal's. */
  const theSite = async () => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const found = browser
        .contexts()[0]
        .pages()
        .find((one) => one.url().startsWith(site));
      if (found) return found;
      await wait(500);
    }
    throw new Error('The website did not open.');
  };
  let guide = await theSite();
  await wait(3000);
  screenshot('11-site.png');
  const seen = await guide.evaluate(async () => ({
    size: [innerWidth, innerHeight],
    refused: await window.__TAURI_INTERNALS__.invoke('journal_folder').then(
      (answer) => `it answered ${answer}`,
      (error) => `refused: ${error}`,
    ),
  }));
  console.log('the website:', JSON.stringify(seen));
  assert.match(seen.refused, /^refused/, 'a website can not ask for the journal');
  await guide.evaluate(() => scrollTo(0, document.getElementById('part-30').offsetTop + 5));
  await wait(6000);
  await page
    .getByRole('button', { name: /^More for / })
    .last()
    .click();
  await wait(1000);
  screenshot('12-menu.png');
  await page.getByRole('button', { name: 'Save as a PDF' }).last().click();
  await page.getByText('Saved as a PDF').first().waitFor({ timeout: 40_000 });
  await wait(500);
  screenshot('13-saved.png');
  assert.equal(readdirSync(join(data, 'guides')).length, 2);
  await page
    .getByRole('button', { name: /^More for / })
    .last()
    .click();
  await page.getByRole('button', { name: 'Make notes and to-dos' }).last().click();
  await page.getByText('Part 30').first().waitFor({ timeout: 40_000 });
  await wait(1500);
  await page.screenshot({ path: join(shots, '14-notes.png') });
  // Its page is still there under this one, so the website only goes out of sight.
  screenshot('14-notes-over-site.png');
  await goTo(page, gamePage);
  await page
    .getByText(/% down the page/)
    .first()
    .waitFor({ timeout: 5000 });
  await openFull();
  guide = await theSite();
  await wait(5000);
  const back = await guide.evaluate(() => scrollY - document.getElementById('part-30').offsetTop);
  console.log('back at the same spot, off by', back);
  assert.ok(Math.abs(back) < 40);

  console.log('step: a video, which needs YouTube, so it only tells');
  await goTo(page, `${gamePage}/link?kind=guide`);
  await page.getByLabel('Link', { exact: true }).last().fill('https://www.youtube.com/watch?v=M7lc1UVf-VE');
  await page.keyboard.press('Control+s');
  await wait(2500);
  await goTo(page, gamePage);
  await page
    .getByRole('button', { name: /^More \(/ })
    .last()
    .click();
  await page
    .getByRole('button', { name: /YouTube/i })
    .last()
    .click();
  await openFull();
  await wait(9000);
  screenshot('15-video.png');
  const player = page.frames().find((frame) => frame.url().includes('youtube.com/embed'));
  console.log(
    'YouTube says:',
    await player?.evaluate(() => document.body.innerText.slice(0, 300)).catch(String),
  );

  console.log('step: a drawing in a note');
  await goTo(page, `${gamePage}/draw`);
  await page.getByLabel('Name of the drawing').last().waitFor({ timeout: 10_000 });
  await page.screenshot({ path: join(shots, '16-drawing.png') });

  console.log('step: get a voice and hear it');
  await page.evaluate(() => {
    window.sounds = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const sound = { state: 'asked', seconds: 0 };
      window.sounds.push(sound);
      this.addEventListener('playing', () =>
        Object.assign(sound, { state: 'plays', seconds: this.duration }),
      );
      this.addEventListener('ended', () => (sound.state = 'ended'));
      return play.call(this);
    };
  });
  await goTo(page, '/voice');
  await page
    .getByRole('button', { name: /^Download Phonon/ })
    .last()
    .click();
  const speaker = page.getByRole('radio', { name: /^Bryony/ }).last();
  await speaker.waitFor({ timeout: 180_000 });
  await speaker.click();
  await page.waitForFunction(() => window.sounds.at(-1)?.state === 'ended', null, { timeout: 60_000 });
  console.log('it said:', JSON.stringify(await page.evaluate(() => window.sounds)));
  await page
    .getByRole('button', { name: /^Test the speed of/ })
    .last()
    .click();
  const speed = page.getByText(/^Fast enough|^Too slow|seconds for each second/).last();
  await speed.waitFor({ timeout: 60_000 });
  console.log(await speed.innerText());
  await page.screenshot({ path: join(shots, '17-voice.png') });

  // windows.yml puts a voice of Windows in place of a microphone. It says the same thing again and again.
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
  const stopped = Date.now();
  await microphone.waitFor({ timeout: 30_000 });
  const wrapUp = (Date.now() - stopped) / 1000;
  console.log('the last words took', wrapUp, 's');
  assert.ok(wrapUp < 10, 'whisper.cpp was built without making it fast');
  console.log('it heard:', await box());
  assert.match(await box(), /ferryman/i);
  await page.screenshot({ path: join(shots, '19-talked.png') });

  console.log('step: the lock');
  await goTo(page, '/lock');
  await page
    .getByRole('switch', { name: /Windows Hello/ })
    .last()
    .click();
  await wait(3000);
  screenshot('20-lock.png');
  await browser.close();
  child.kill();
  await wait(3000);
  // This machine has no PIN, so nobody can turn it on here. As if there had been one, and it was removed.
  const lockFile = join(data, 'lock.json');
  writeFileSync(lockFile, JSON.stringify({ ...JSON.parse(readFileSync(lockFile, 'utf8')), isOn: true }));
  ({ child, browser, page } = await open(false, { PRESS_PAUSE_STAYS_LOCKED: '1' }));
  await wait(5000);
  screenshot('21-locked.png');
  const theCover = () =>
    browser
      .contexts()[0]
      .pages()
      .find((one) => one.url().includes('lock.localhost'));
  await theCover().getByRole('link', { name: 'Unlock' }).click();
  await wait(2000);
  assert.ok(await theCover().getByText('Your journal is locked').isVisible(), 'a no leaves it locked');
  // Playwright makes every page say that it is visible, so the program is asked, and screen 21 shows the rest.
  const { isLocked } = await page.evaluate(() => window.__TAURI__.core.invoke('lock_status'));
  assert.equal(isLocked, true);
  await browser.close();
  child.kill();
  await wait(3000);
  ({ child, browser, page } = await open());
  await page.getByText('Pretend Game').first().waitFor({ timeout: 30_000 });
  await wait(4000);
  screenshot('22-opened.png');
  const { isOn } = JSON.parse(readFileSync(lockFile, 'utf8'));
  assert.equal(isOn, false, 'without a PIN it opens and turns itself off');
} catch (error) {
  await page.screenshot({ path: join(shots, 'failed.png') }).catch(() => undefined);
  screenshot('failed-desktop.png');
  throw error;
} finally {
  child.kill();
}
process.exit(0);
