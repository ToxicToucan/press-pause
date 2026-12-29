// Takes the pictures of the app for the website, from its browser preview.
//
//   npm run web -- --port 8099        in one window
//   node website/pictures.js /tmp/shots   in another
//   python3 website/build.py /tmp/shots   makes the site from them
//
// It fills an empty journal with made-up games (pictures.csv) and the sample game, then
// goes through the same pages once for each theme. Nothing here touches a real journal.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const app = 'http://localhost:8099';
const out = path.resolve(process.argv[2] ?? 'shots');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'press-pause-'));
const themes = {
  beige: 'Beige',
  midnight: 'Midnight',
  brown: 'Brown',
  cereal: 'Cereal Lane',
  poster: 'Poster',
  ninetyeight: 'Ninety-Eight',
  onebit: 'One-Bit',
  bluedisk: 'Blue Disk',
  phosphor: 'Phosphor',
};

/** Opens a browser with its own copy of a journal, so themes can be done side by side. */
async function withPage(folder, scale, work) {
  const browser = await chromium.launchPersistentContext(folder, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: scale,
    hasTouch: true,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(20_000);
  const go = async (where, wait = 3000) => {
    await page.goto(app + where);
    await page.waitForTimeout(wait);
  };
  try {
    return await work(page, go);
  } finally {
    await browser.close();
  }
}

/** The journal every theme starts from. Returns the address of the sample game. */
function fillJournal(folder) {
  return withPage(folder, 1, async (page, go) => {
    await go('/spreadsheet', 6000);
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByText('Choose a spreadsheet').last().click(),
    ]);
    await chooser.setFiles(path.join('website', 'pictures.csv'));
    await page.getByText('Bring these games in').last().click();
    await page.waitForTimeout(2000);

    await go('/more');
    await page.getByText('Add a sample game').last().click();
    await page.waitForURL(/\/game\//, { timeout: 30_000 });
    const game = new URL(page.url()).pathname;

    await go(`${game}/picture`);
    await page
      .getByLabel(/^Picture 1, light/)
      .last()
      .click();
    await page.waitForTimeout(1200);

    await go('/player-look');
    await page.getByText('Pirate').first().click();
    await page.getByText('Save', { exact: true }).first().click();
    await page.waitForTimeout(1200);

    // The game that stands beside the computer.
    await go('/', 4000);
    await page.getByText('Switch', { exact: true }).first().click();
    await page.getByText('Lantern Hollow (sample)').last().click();
    await page.waitForTimeout(1200);
    await switchJokes(page, go);
    return game;
  });
}

/** The joke names of consoles stay off the shelves here until someone has checked them as trademarks. */
async function switchJokes(page, go) {
  await go('/shelves');
  await page.getByText('Joke names for consoles').click();
  await page.waitForTimeout(800);
}

async function pictures(id, start, game) {
  const folder = path.join(temp, id);
  fs.cpSync(start, folder, { recursive: true });
  const save = (page, name) => page.screenshot({ path: path.join(out, `${id}-${name}.png`) });
  const shelves = async (page, go) => {
    await go('/', 4000);
    await page.mouse.move(200, 500);
    await page.mouse.wheel(0, 1320);
    await page.waitForTimeout(1500);
  };

  await withPage(folder, 2, async (page, go) => {
    await go('/colors');
    await page.getByText(themes[id], { exact: true }).last().click();
    await page.waitForTimeout(1000);
    await shelves(page, go);
    await save(page, 'shelves');
    for (const name of ['board', 'timeline']) {
      await go(`${game}/${name}`);
      await save(page, name);
    }
    await go('/player');
    await save(page, 'player');
    await go(game);
    await page.getByText('Maps', { exact: true }).first().click();
    await page.waitForTimeout(1500);
    await save(page, 'maps');
    await page.setViewportSize({ width: 951, height: 669 });
    await go(game, 3500);
    await save(page, 'duo');
  });

  // The boxes on the site's own shelf are cut out of these two, so they are twice as sharp.
  await withPage(folder, 4, async (page, go) => {
    await shelves(page, go);
    await save(page, 'trio');
    await switchJokes(page, go);
    await go('/', 4000);
    await save(page, 'stand');
  });
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const start = path.join(temp, 'start');
  const game = await fillJournal(start);
  console.log('The journal is ready.');
  const waiting = Object.keys(themes);
  const worker = async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      await pictures(id, start, game);
      console.log(themes[id]);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  fs.rmSync(temp, { recursive: true, force: true });
}

main();
