import {expect, test} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.route('**/opening/scene.json', route => route.fulfill({json: {enabled: false}}));
});

test('command palette opens, searches papers, toggles theme, and closes on Escape', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/zh/');
  await page.getByRole('button', {name: '打开快速索引'}).click();
  const dialog = page.locator('.palette');
  await expect(dialog).toBeVisible();

  await dialog.locator('input').fill('Attention Residuals');
  await expect(dialog.locator('[cmdk-item]', {hasText: 'Attention Residuals'})).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.keyboard.press('Control+k');
  await expect(dialog).toBeVisible();
  await dialog.locator('[cmdk-item]', {hasText: '切换日夜主题'}).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(dialog).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('reading topic pills stay synced with select and filter papers', async ({page}) => {
  await page.goto('/zh/reading/');
  const memoryPill = page.locator('.topic-pills button', {hasText: 'Memory'});
  await expect(memoryPill).toBeVisible();
  await memoryPill.click();

  await expect(memoryPill).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('combobox', {name: '论文主题'})).toHaveValue('Memory');
  const cards = await page.locator('.reading-card .paper-tags').allTextContents();
  expect(cards.length).toBeGreaterThan(0);
  for (const tags of cards) expect(tags).toContain('Memory');
});

test('ambient canvas, cursor ribbon, and scroll progress respect motion-off and reduced-motion', async ({page}, info) => {
  await page.goto('/');
  await expect(page.locator('.ambient-canvas')).toBeVisible();
  await expect(page.locator('.scroll-progress-bar')).toBeAttached();
  if (info.project.name === 'desktop') {
    await expect(page.locator('.cursor-ribbon')).toBeVisible();
  }

  await page.evaluate(() => {document.documentElement.dataset.motion = 'off';});
  await expect(page.locator('.ambient-canvas')).not.toBeVisible();
  await expect(page.locator('.scroll-progress-bar')).not.toBeVisible();
  if (info.project.name === 'desktop') {
    await expect(page.locator('.cursor-ribbon')).not.toBeVisible();
  }

  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.evaluate(() => {document.documentElement.dataset.motion = 'on';});
  await expect(page.locator('.ambient-canvas')).not.toBeVisible();
  if (info.project.name === 'desktop') {
    await expect(page.locator('.cursor-ribbon')).not.toBeVisible();
  }
});

test('seasonal particles keep moving after switching seasons and resuming motion', async ({page}) => {
  await page.goto('/zh/');
  const canvas = page.locator('.ambient-canvas');
  const sample = () => canvas.evaluate(el => {
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    for (let i = 3; i < pixels.length; i += 4) sum += pixels[i] * i;
    return sum;
  });
  for (const season of ['spring','summer','autumn','winter']) {
    await page.evaluate(s => window.dispatchEvent(
      new CustomEvent('eugene-action', {detail: 'season:' + s})
    ), season);
    await expect(page.locator('html')).toHaveAttribute('data-season', season);
    await expect(canvas).toBeVisible();
    await expect.poll(sample).toBeGreaterThan(0);
    const previous = await sample();
    await expect.poll(sample).not.toBe(previous);
  }
  const toggle = page.getByRole('button', {name: '开关背景动效'});
  await toggle.click();
  await expect(canvas).toBeHidden();
  await toggle.click();
  await expect(canvas).toBeVisible();
  await expect.poll(sample).toBeGreaterThan(0);
});

test('reading bookmarks persist, saved pill filters, and BibTeX button works', async ({page}) => {
  await page.goto('/zh/reading/');
  const firstCard = page.locator('.reading-card').first();
  await expect(firstCard).toBeVisible();
  const title = (await firstCard.locator('.paper-title').textContent())?.trim() || '';
  expect(title.length).toBeGreaterThan(0);
  const bookmarkBtn = firstCard.locator('.paper-bookmark-btn');

  await bookmarkBtn.click();
  await expect(bookmarkBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(firstCard.locator('.paper-bibtex')).toBeVisible();

  const savedPill = page.locator('.topic-pill-saved');
  await expect(savedPill).toContainText('1');
  await savedPill.click();
  await expect(page.locator('.reading-card')).toHaveCount(1);
  await expect(page.locator('.reading-card .paper-title')).toHaveText(title);

  await page.reload();
  await expect(page.locator('.reading-card').first().locator('.paper-bookmark-btn')).toHaveAttribute('aria-pressed', 'true');
});

test('updates error retry button is transparent and back-to-top appears on scroll', async ({page}) => {
  await page.route('**/api/portal/updates*', route => route.abort());
  await page.goto('/zh/updates/');
  const retryBtn = page.locator('.updates-status button.text-link');
  await expect(retryBtn).toBeVisible();
  const bg = await retryBtn.evaluate(el => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe('rgb(128, 128, 128)');

  await page.goto('/zh/');
  await page.evaluate(() => window.scrollTo(0, 700));
  await expect(page.locator('.back-to-top')).toHaveClass(/is-visible/);
});

test('music deck expands cleanly on desktop without breaking audio controls', async ({page}, info) => {
  await page.addInitScript(() => localStorage.setItem('yuecheng-music', 'off'));
  await page.goto('/zh/');
  await expect(page.locator('.music-copy strong')).toHaveText("Can't Give Up");

  if (info.project.name === 'desktop') {
    const toggleDeck = page.getByRole('button', {name: '音乐控制面板'});
    await expect(toggleDeck).toBeVisible();
    await toggleDeck.click();
    await expect(page.locator('.music-deck')).toBeVisible();
    await toggleDeck.click();
    await expect(page.locator('.music-deck')).toHaveCount(0);
  }
});
