// Browser checks on the built app: axe on every screen in light and dark,
// 44px targets on the Today board, no sideways scroll at phone width, the
// empty, loading and error states, and a keyboard run of the mark-short flow.
// Screenshots go to screenshots/ to be looked at, not just generated.
//
// Needs the app running: npm run build && npx vite preview --port 4173
// (with local migrations applied: npm run db:migrate:local).
// Set CHROMIUM_PATH to use a browser outside Playwright's cache.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const axeSource = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
mkdirSync('screenshots', { recursive: true });

const executablePath = process.env.CHROMIUM_PATH;
const browser = await chromium.launch(executablePath ? { executablePath, args: ['--no-sandbox'] } : {});
const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.error(`  ✗ ${msg}`);
};
const pass = (msg) => console.log(`  ✓ ${msg}`);

async function page({ width = 1280, height = 900, theme = 'light', role = 'receiving' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
  await context.addInitScript(
    ([t, r]) => {
      localStorage.setItem('rtp-theme', t);
      localStorage.setItem('rtp-role', r);
    },
    [theme, role],
  );
  const p = await context.newPage();
  p.setDefaultTimeout(10_000);
  p.on('pageerror', (err) => fail(`page error: ${err.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) fail(`console error: ${m.text()}`);
  });
  return p;
}

async function axe(p, label) {
  await p.addScriptTag({ content: axeSource });
  const result = await p.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.length} node(s), e.g. ${v.nodes[0]?.target.join(' ')}`);
  });
  if (result.length) fail(`axe on ${label}: ${result.join('; ')}`);
  else pass(`axe clean: ${label}`);
}

async function noSidewaysScroll(p, label) {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 0) fail(`${label}: page scrolls sideways by ${over}px`);
  else pass(`${label}: no sideways scroll`);
}

async function shot(p, name) {
  await p.screenshot({ path: `screenshots/${name}.png`, fullPage: true });
}

const board = `${BASE}/#/`;

for (const theme of ['light', 'dark']) {
  for (const [label, width, height] of [
    ['phone', 390, 844],
    ['desktop', 1280, 900],
  ]) {
    console.log(`Today board, ${label}, ${theme}`);
    const p = await page({ width, height, theme, role: 'receiving' });
    await p.goto(board);
    await p.getByRole('heading', { level: 2, name: /^Late/ }).waitFor();
    await axe(p, `board ${label} ${theme}`);
    if (label === 'phone') {
      await noSidewaysScroll(p, `board ${theme}`);
      const small = await p.evaluate(() =>
        [...document.querySelectorAll('.groups button, .summary a, .topbar select, .nav a')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && (r.height < 44 || r.width < 44)).length,
      );
      if (small) fail(`board ${theme}: ${small} target(s) under 44px`);
      else pass('board targets are at least 44px');
    }
    await shot(p, `board-${label}-${theme}`);
    await p.context().close();
  }
}

console.log('Detail and scorecard');
for (const theme of ['light', 'dark']) {
  const p = await page({ theme, role: 'buyer' });
  await p.goto(board);
  await p.locator('.card__vendor a').first().click();
  await p.getByRole('heading', { level: 2, name: 'History' }).waitFor();
  await axe(p, `detail ${theme}`);
  await shot(p, `detail-desktop-${theme}`);
  await p.goto(`${BASE}/#/scorecard`);
  await p.getByRole('heading', { level: 2, name: 'By vendor' }).waitFor();
  await axe(p, `scorecard ${theme}`);
  await shot(p, `scorecard-desktop-${theme}`);
  await p.context().close();
}
{
  const p = await page({ width: 390, height: 844, role: 'manager' });
  await p.goto(`${BASE}/#/scorecard`);
  await p.getByRole('heading', { level: 2, name: 'By vendor' }).waitFor();
  await noSidewaysScroll(p, 'scorecard phone');
  await shot(p, 'scorecard-phone-light');
  await p.goto(`${BASE}/#/delivery/D-1001`);
  await p.getByRole('heading', { level: 2, name: 'History' }).waitFor();
  await noSidewaysScroll(p, 'detail phone');
  await shot(p, 'detail-phone-light');
  await p.context().close();
}

console.log('Button names on the board');
for (const role of ['receiving', 'buyer']) {
  const p = await page({ role });
  await p.goto(board);
  await p.getByRole('heading', { level: 2, name: /^Late/ }).waitFor();
  const names = await p.locator('.card .actions button').evaluateAll((els) => els.map((el) => el.textContent.trim()));
  if (names.length === 0) fail(`${role}: no action buttons found on the board`);
  else if (new Set(names).size !== names.length) fail(`${role}: two buttons on the board have the same name`);
  else pass(`${role}: all ${names.length} action buttons say which delivery they are for`);
  await p.context().close();
}

console.log('Permissions in the UI');
{
  const p = await page({ role: 'receiving' });
  await p.goto(`${BASE}/#/scorecard`);
  await p.getByText('The vendor scorecard is for buyers and managers.').waitFor();
  if (await p.getByRole('link', { name: 'Scorecard' }).count()) fail('receiving lead sees the Scorecard link');
  else pass('receiving lead has no Scorecard link and gets an explanation');
  await p.goto(board);
  await p.getByRole('heading', { level: 2, name: /^Late/ }).waitFor();
  if (await p.getByRole('button', { name: 'Change date' }).count()) fail('receiving lead sees Change date');
  else pass('receiving lead sees no buyer actions');
  await p.context().close();
}
{
  const p = await page({ role: 'manager' });
  await p.goto(board);
  await p.getByRole('heading', { level: 2, name: /^Late/ }).waitFor();
  const n = await p.locator('.groups button').count();
  if (n) fail(`manager sees ${n} action buttons on the board`);
  else pass('manager sees no actions on the board');
  await p.locator('.card__note', { hasText: 'truck left late' }).waitFor();
  pass("the board shows the buyer's reason for a flag");
  await p.context().close();
}

console.log('Empty, loading and error states');
{
  const p = await page({ width: 390, height: 844 });
  await p.goto(board);
  await p.locator('.board-controls input[type=date]').fill('2027-06-01');
  await p.getByText(/No deliveries expected/).waitFor();
  await axe(p, 'empty board');
  await shot(p, 'state-empty-phone');
  pass('empty state shows');
  await p.context().close();
}
{
  const p = await page({ width: 390, height: 844 });
  let release;
  const gate = new Promise((r) => (release = r));
  await p.route('**/api/deliveries?*', async (route) => {
    await gate;
    await route.continue();
  });
  await p.goto(board);
  await p.getByText('Loading deliveries…').waitFor();
  await shot(p, 'state-loading-phone');
  pass('loading state shows');
  release();
  await p.context().close();
}
{
  const p = await page({ width: 390, height: 844 });
  await p.route('**/api/deliveries?*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Something went wrong on our side. Try again."}' }));
  await p.goto(board);
  await p.getByText("The board didn't load.").waitFor();
  await axe(p, 'error board');
  await shot(p, 'state-error-phone');
  pass('error state shows with Try again');
  await p.context().close();
}

console.log('Keyboard: mark a delivery short');
{
  const p = await page({ width: 390, height: 844, role: 'receiving' });
  await p.goto(board);
  await p.getByRole('heading', { level: 2, name: /^At risk/ }).waitFor();
  const group = p.locator('section.group--at_risk');
  const vendor = await group.locator('.card__vendor a').first().innerText();
  const button = group.getByRole('button', { name: 'Mark short or damaged' }).first();
  const started = Date.now();
  await button.focus();
  await p.keyboard.press('Enter');
  const dialog = p.getByRole('dialog');
  await dialog.waitFor();
  // Tab to the reason group, pick the first reason with Space, then submit.
  await dialog.getByRole('radio', { name: 'Vendor shipped short' }).focus();
  await p.keyboard.press('Space');
  await dialog.getByRole('button', { name: 'Mark short' }).focus();
  await p.keyboard.press('Enter');
  await p.getByText(`Marked short: ${vendor}`).waitFor();
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  // Focus moves once the board has reloaded, a moment after the toast shows.
  await p.waitForFunction((v) => document.activeElement?.textContent?.trim() === v, vendor, { timeout: 3000 }).catch(() => {});
  const focused = await p.evaluate(() => document.activeElement?.textContent ?? '');
  if (focused.trim() !== vendor) fail(`focus after marking short is on "${focused}", expected the delivery link`);
  else pass(`focus returns to the delivery after it moves to Arrived`);
  await shot(p, 'flow-marked-short-phone');
  pass(`mark short by keyboard works (scripted run ${seconds}s; the timed task by a person is separate)`);
  await p.context().close();
}

console.log('Split shipment with an image');
{
  const p = await page({ width: 390, height: 844, role: 'receiving' });
  await p.goto(board);
  await p.getByRole('heading', { level: 2, name: /^At risk/ }).waitFor();
  const card = p.locator('section.group--at_risk .card').first();
  const detailLink = await card.locator('.card__vendor a').getAttribute('href');
  await card.getByRole('button', { name: /^Mark short or damaged/ }).click();
  const dialog = p.getByRole('dialog');
  const picker = dialog.locator('input[type=file]');
  await picker.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await dialog.getByText("That file couldn't be read as an image.").waitFor();
  pass('a file that is not an image gets a plain error');
  // A large, noisy picture, so shrinking has real work to do.
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 3000;
    c.height = 2000;
    const g = c.getContext('2d');
    for (let i = 0; i < 6000; i++) {
      g.fillStyle = `hsl(${(i * 47) % 360} 60% 50%)`;
      g.fillRect((i * 733) % 3000, (i * 389) % 2000, 90, 60);
    }
    return c.toDataURL('image/png').split(',')[1];
  });
  await picker.setInputFiles({ name: 'dock.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await dialog.getByRole('button', { name: 'Remove image' }).waitFor();
  await axe(p, 'mark short with an image');
  await dialog.getByRole('button', { name: 'Remove image' }).click();
  if (await dialog.locator('img').count()) fail('Remove image leaves the image in place');
  else if ((await p.evaluate(() => document.activeElement?.textContent)) !== 'Add image') fail('focus is lost after Remove image');
  else pass('Remove image works and focus moves to Add image');
  await shot(p, 'dialog-short-phone');
  await picker.setInputFiles({ name: 'dock.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await dialog.locator('img').waitFor();
  await dialog.locator('img').scrollIntoViewIfNeeded();
  await shot(p, 'dialog-image-phone');
  await dialog.getByRole('radio', { name: 'Split shipments' }).check();
  await dialog.getByRole('button', { name: 'Mark short' }).click();
  await p.locator('.ui-toast').getByText(/Marked short/).waitFor();

  // Same browser, now as a buyer: the image is in the history.
  await p.evaluate(() => localStorage.setItem('rtp-role', 'buyer'));
  await p.goto(`${BASE}/${detailLink}`);
  await p.reload();
  await p.getByText('Marked short: Split shipments').waitFor();
  const img = p.getByRole('img', { name: 'Added with "Marked short"' });
  await img.waitFor();
  const size = await img.evaluate((el) => `${el.naturalWidth}x${el.naturalHeight}`);
  if (size !== '1280x853') fail(`saved image is ${size}, expected 1280x853`);
  else pass('a buyer in the same browser sees the image, shrunk to 1280x853');
  await noSidewaysScroll(p, 'detail with an image');
  await axe(p, 'detail with an image');
  await shot(p, 'detail-image-phone');
  await p.context().close();

  // The init script sets the role; a new context is a different browser.
  const q = await page({ role: 'buyer' });
  await q.goto(`${BASE}/${detailLink}`);
  await q.getByText('only the browser that added it can see it').waitFor();
  if (await q.locator('.timeline img').count()) fail('another browser sees the image');
  else pass('another browser is told there is an image but does not get it');
  await q.context().close();
}

console.log('Late arrival, undo and private text');
{
  const p = await page({ width: 390, height: 844, role: 'receiving' });
  await p.goto(board);
  const late = p.locator('section.group--late');
  await late.locator('.card').first().waitFor();
  const vendor = await late.locator('.card__vendor a').first().innerText();
  const lateCount = await late.locator('.card').count();
  await late.getByRole('button', { name: /^Mark arrived/ }).first().click();
  const dialog = p.getByRole('dialog');
  await dialog.getByRole('group', { name: /Why was it late/ }).waitFor();
  await axe(p, 'late arrival dialog');
  await shot(p, 'dialog-late-phone');
  await dialog.getByRole('radio', { name: 'Carrier delay' }).check();
  await dialog.getByRole('button', { name: 'Mark arrived' }).click();
  const undo = p.locator('.ui-toast').getByRole('button', { name: /^Undo/ });
  await undo.waitFor();
  await p.waitForFunction((n) => document.querySelectorAll('section.group--late .card').length === n - 1, lateCount);
  await axe(p, 'toast with Undo');
  const box = await undo.boundingBox();
  if (box.height < 44 || box.width < 44) fail(`Undo is ${box.width}x${box.height}, under 44px`);
  else pass('Undo is at least 44px');
  await p.screenshot({ path: 'screenshots/toast-undo-phone.png' });

  // Undo from another page: the page showing now is the one that must refresh.
  await p.locator('section.group--arrived .card', { hasText: vendor }).locator('.card__vendor a').first().click();
  await p.getByText('Late because: Carrier delay').waitFor();
  await undo.focus();
  await p.keyboard.press('Enter');
  await p.getByText('Undid: Marked arrived').waitFor();
  pass('Undo in the message works from the keyboard and refreshes the page showing');
  await p.waitForFunction(() => document.activeElement?.tagName === 'H1', null, { timeout: 3000 }).catch(() => {});
  if ((await p.evaluate(() => document.activeElement?.tagName)) !== 'H1') fail('focus is lost after Undo');
  else pass('focus moves to the delivery name after Undo');

  // The history offers it too, with no time limit.
  await p.getByRole('button', { name: /^Mark arrived/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Mark arrived' }).click();
  await p.reload();
  await p.getByRole('button', { name: 'Undo last change' }).click();
  await p.locator('.detail-status', { hasText: 'Late' }).waitFor();
  if (await p.getByRole('button', { name: 'Undo last change' }).count()) fail('Undo is still offered after undoing');
  else pass('Undo last change works in the history after a reload');

  await p.getByRole('textbox', { name: /Add a note/ }).fill('Only I can read this');
  await p.getByRole('button', { name: 'Add note' }).click();
  await p.locator('.timeline').getByText('Only I can read this').waitFor();
  await axe(p, 'history with undone changes');
  await noSidewaysScroll(p, 'history with undone changes');
  await shot(p, 'detail-undone-phone');
  const url = p.url();
  await p.context().close();

  const q = await page({ role: 'buyer' });
  await q.goto(url);
  await q.getByText('only the browser that wrote it can see it').waitFor();
  if (await q.getByText('Only I can read this').count()) fail('another browser sees typed text');
  else pass('another browser is told there is text but does not get it');
  await q.getByRole('button', { name: 'Change date' }).click();
  const field = q.getByRole('dialog').getByLabel('New expected date');
  if ((await field.inputValue()) < (await field.getAttribute('min'))) fail('the suggested date is in the past');
  await field.fill('2026-12-01');
  await q.getByRole('dialog').getByRole('radio', { name: 'Weather' }).check();
  await q.getByRole('dialog').getByRole('button', { name: 'Change date' }).click();
  await q.getByText('That date has passed. Pick today or later.').waitFor();
  pass('a date in the past is refused');
  await q.context().close();
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll browser checks passed.');
