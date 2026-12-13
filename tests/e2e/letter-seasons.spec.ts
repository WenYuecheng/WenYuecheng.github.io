import { expect, test } from '@playwright/test';
import { privateAccount, privateHome } from './private-fixture';

test.beforeEach(async ({ page }) => {
  await page.route('**/opening/scene.json', r => r.fulfill({ json: { enabled: false } }));
  await page.route('**/auth/me', r => r.fulfill({ status: 401 }));
  await page.route(/\/updates(?:\?.*)?$/, r =>
    r.fulfill({
      json: {
        updates: [
          {
            id: 'u-spring',
            body: '春日书房的第一封明信片。',
            bodyZh: '春日书房的第一封明信片。',
            bodyEn: 'First spring postcard from the study.',
            createdAt: '2026-04-12T08:00:00Z',
            updatedAt: '2026-04-12T08:00:00Z',
          },
          {
            id: 'u-autumn',
            body: '秋日银杏落满窗台。',
            bodyZh: '秋日银杏落满窗台。',
            bodyEn: 'Autumn ginkgo leaves on the windowsill.',
            createdAt: '2026-10-18T08:00:00Z',
            updatedAt: '2026-10-18T08:00:00Z',
          },
        ],
        page: 1,
        pageSize: 10,
        total: 2,
        totalPages: 1,
      },
    }),
  );
  await page.route(/\/messages(?:\?.*)?$/, r =>
    r.fulfill({
      json: {
        messages: [
          {
            id: 'm-1',
            name: 'Reader',
            message: '愿四季皆有来信与灯火。',
            createdAt: '2026-10-28T10:00:00Z',
          },
        ],
        page: 1,
        pageSize: 12,
        total: 1,
        totalPages: 1,
      },
    }),
  );
});

test('home 7-layer window study supports seasons, motion tiers, interactive desk props and single sealed panel', async ({
  page,
}, info) => {
  await page.goto('/zh/');
  const hero = page.locator('.window-cinema-hero');
  await expect(hero).toBeVisible();

  // Consolidated single anonymous login invitation on home (instead of duplicated panels)
  await expect(page.locator('.locked-panel')).toHaveCount(1);

  // Switch to Spring blossoms for day showcase
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('eugene-action', { detail: 'season:spring' })),
  );
  await expect(page.locator('html')).toHaveAttribute('data-season', 'spring');

  // Window white fox whisper bubble
  await page.locator('.prop-window-fox').click();
  await expect(page.locator('.window-fox-whisper')).toBeVisible();
  await page.screenshot({ path: `test-results/showcase-home-day-${info.project.name}.png` });

  // Brass desk lamp toggles day/night
  const wasDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.locator('.prop-desk-lamp').click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
    .toBe(!wasDark);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `test-results/showcase-home-night-${info.project.name}.png` });

  // Switch across all 4 seasons and 3 motion tiers via shell actions
  for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
    await page.evaluate(
      s => window.dispatchEvent(new CustomEvent('eugene-action', { detail: `season:${s}` })),
      season,
    );
    await expect(page.locator('html')).toHaveAttribute('data-season', season);
    await expect(page.locator('.seasonal-branch-img')).toHaveAttribute(
      'data-branch-src',
      `/images/layers/home/branch-${season}.webp`,
    );
  }

  for (const tier of ['lite', 'static', 'immersive'] as const) {
    await page.evaluate(
      t => window.dispatchEvent(new CustomEvent('eugene-action', { detail: `tier:${t}` })),
      tier,
    );
    await expect(page.locator('html')).toHaveAttribute('data-motion-tier', tier);
  }

  // Desk books -> Cloud Library (/zh/reading/)
  await page.locator('.prop-desk-books').click();
  await expect(page).toHaveURL('/zh/reading/');

  // Return home and test desk letters -> Time Post Office (/zh/updates/)
  await page.goto('/zh/');
  await page.locator('.prop-desk-letters').click();
  await expect(page).toHaveURL('/zh/updates/');
});

test('anonymous visitors can operate Agent, RSI and PEFT interactive labs without leaking private projects', async ({
  page,
}, info) => {
  await page.goto('/zh/projects/');
  const lab = page.locator('#research-lab');
  await expect(lab).toBeVisible();

  // Private projects stay locked for anonymous visitors
  await expect(page.locator('.project-card')).toHaveCount(0);
  await expect(page.locator('.locked-panel')).toHaveCount(1);

  // 1. Agent tab: custom prompt trace
  await lab.getByLabel('输入示例任务').fill('对比 LoRA 低秩参数效率');
  await lab.getByRole('button', { name: '推演流程' }).click();
  await expect(lab.locator('.lab-task-banner')).toContainText('LoRA');
  await expect(lab.locator('.agent-node')).toHaveCount(4);

  // 2. RSI tab: switch between promotion (v1.2) and safe rollback (v1.1)
  await lab.getByRole('tab', { name: /RSI/ }).click();
  await expect(lab.locator('.rsi-version-pill')).toContainText('1.2');
  await lab.getByRole('button', { name: /自动回滚/ }).click();
  await expect(lab.locator('.rsi-version-pill')).toContainText('1.1');

  // 3. PEFT tab: changing rank r dynamically updates live trainable LoRA parameters
  await lab.getByRole('tab', { name: /PEFT/ }).click();
  const trainable = lab.getByTestId('peft-trainable-params');
  await expect(trainable).toHaveText('8.39M'); // d=4096, L=32, qkvo (4), r=8 => 8,388,608
  await lab.getByRole('button', { name: 'r=32', exact: true }).click();
  await expect(trainable).toHaveText('33.55M'); // 4x larger => 33,554,432
  await page.screenshot({ path: `test-results/showcase-projects-peft-${info.project.name}.png` });

  // Signed-in member sees bespoke themed project detail rooms
  await privateAccount(page, 'user');
  const weyra = {
    slug: 'weyra',
    tags: ['Agents'],
    coverAsset: 'weyra',
    backdrop: '/images/generated/weyra-cover.webp',
    accent: 'lavender',
    links: [],
    title: 'Weyra',
    kicker: 'Agent Runtime',
    summary: 'Starry agent workspace',
    description: 'Verified member summary for Weyra.',
  };
  await page.route('**/content/projects/weyra**', r => r.fulfill({ json: { project: weyra } }));
  await page.goto('/zh/projects/weyra/');
  await expect(page.locator('.project-detail.theme-weyra')).toBeVisible();
});

test('Cloud Library shows first paper above the fold on desktop, opens bilingual drawer and toggles views', async ({
  page,
}, info) => {
  await page.goto('/zh/reading/');
  const firstCard = page.locator('.reading-card').first();
  await expect(firstCard).toBeVisible();

  if (info.project.name === 'desktop') {
    const box = await firstCard.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeLessThan(720);
  }

  // Open ReadingDrawer and check bilingual notes + related recommendations
  await firstCard.locator('.paper-drawer-trigger').click();
  const drawer = page.locator('.reading-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText('中文札记');
  await expect(drawer).toContainText('英文摘要札记');
  await expect(drawer.locator('.drawer-related-item').first()).toBeVisible();
  await page.screenshot({ path: `test-results/showcase-reading-drawer-${info.project.name}.png` });
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);

  // Toggle compact bookmark list view
  const viewGroup = page.getByRole('group', { name: '目录视图模式' });
  await viewGroup.locator('button').nth(1).click();
  await expect(page.locator('.reading-card.is-bookmark-row').first()).toBeVisible();
});

test('Time Post Office groups by month & hides empty pagination; Wishing Tree, Mailbox & Turntable respond cleanly', async ({
  page,
  context,
}, info) => {
  // 1. Time Post Office non-empty grouped postcards + single-page hides redundant pagination
  await page.goto('/zh/updates/');
  await expect(page.locator('.update-card')).toHaveCount(2);
  await expect(page.getByRole('navigation', { name: '动态分页' })).toHaveCount(0);

  // Empty updates shows poetic blank desk & fountain pen SVG
  await page.route(/\/updates(?:\?.*)?$/, r =>
    r.fulfill({ json: { updates: [], page: 1, pageSize: 10, total: 0, totalPages: 1 } }),
  );
  await page.reload();
  await expect(page.locator('.post-office-empty')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '动态分页' })).toHaveCount(0);

  // 2. Starlight Wishing Tree hanging notes & list toggle
  await page.goto('/zh/guestbook/');
  await expect(page.locator('.wishing-hanging-item').first()).toBeVisible();
  if (info.project.name === 'desktop') {
    await page.locator('.vinyl-turntable-widget .music-deck-toggle').click();
    await expect(page.locator('.vinyl-cabinet')).toBeVisible();
    await expect(page.locator('.vinyl-tonearm')).toBeVisible();
  }
  await page.screenshot({
    path: `test-results/showcase-wishing-turntable-${info.project.name}.png`,
  });

  // 3. Garden Mailbox stamp copy with postmark seal for verified visitors & flying-letter finale
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await privateAccount(page, 'user');
  await page.route('**/content/home**', r =>
    r.fulfill({
      json: {
        ...privateHome,
        contact: { ...privateHome.contact, email: 'verified@university.edu' },
      },
    }),
  );
  await page.goto('/zh/contact/');
  await page.locator('.garden-mailbox-hotspot').click();
  await expect(page.locator('.contact-page.is-mailbox-open')).toBeVisible();
  await page.locator('.email-card .copy-button').click();
  await expect(page.locator('.postmark-seal-stamp')).toBeVisible();
  await expect(page.locator('.contact-finale-horizon')).toBeVisible();
  await page.screenshot({
    path: `test-results/showcase-contact-mailbox-${info.project.name}.png`,
    fullPage: true,
  });
});

test('all core routes maintain zero horizontal overflow across 320px to 1920px viewports', async ({
  page,
}) => {
  for (const route of ['/zh/', '/zh/projects/', '/zh/reading/', '/zh/updates/', '/zh/guestbook/', '/zh/contact/']) {
    await page.goto(route);
    for (const width of [320, 390, 430, 768, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 860 });
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(fits, `Horizontal overflow at ${route} (${width}px)`).toBe(true);
    }
  }
});

test('static pages hydrate across calendar boundaries before applying the local season', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const [month, season] of [[3, 'spring'], [9, 'autumn']] as const) {
    await page.clock.setFixedTime(new Date(2031, month, 15));
    await page.goto('/zh/');
    await expect(page.locator('html')).toHaveAttribute('data-opening', 'complete');
    await expect(page.locator('.window-cinema-hero')).toHaveClass(new RegExp('season-' + season));
    await expect(page.locator('.site-footer small')).toContainText('2031');
  }
  expect(errors).toEqual([]);
});

test('vinyl controls and the environment menu share one sound preference', async ({page}, info) => {
  await page.goto('/zh/');
  if (info.project.name === 'desktop') {
    await page.locator('.music-deck-toggle').click();
    await page.locator('.vinyl-sfx-toggle').click();
    await page.locator('.season-pill-trigger').click();
    const sound = page.locator('.env-inline-toggle').first();
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await sound.click();
    await expect(page.locator('.vinyl-sfx-toggle')).toHaveAttribute('aria-pressed', 'false');
  } else {
    await expect(page.locator('html')).toHaveAttribute('data-opening', 'complete');
    await page.locator('.season-pill-trigger').click();
    await page.locator('.env-inline-toggle').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-sfx', 'on');
  }
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-sfx', info.project.name === 'desktop' ? 'off' : 'on');
});

test('both navigation bars and the season panel stay inside narrow viewports', async ({page}) => {
  for (const path of ['/contact/', '/zh/contact/']) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 430, 768, 920]) {
      await page.setViewportSize({width, height: 680});
      await page.locator('.season-pill-trigger').click();
      await expect(page.locator('.env-studio-popover')).toBeVisible();
      const clipped = await page.locator('.nav-tools > :is(a, button), .season-pill-trigger, .env-studio-popover')
        .evaluateAll(nodes => nodes.filter(node => {
          const rect = node.getBoundingClientRect();
          return rect.width && (rect.left < 0 || rect.right > innerWidth || rect.bottom > innerHeight);
        }).map(node => node.className));
      expect(clipped, path + ' at ' + width).toEqual([]);
      await page.keyboard.press('Escape');
    }
  }
});

test('English library and wall controls fit the narrowest phone', async ({page}) => {
  await page.setViewportSize({width: 320, height: 844});
  await page.goto('/reading/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.topic-pill-bg').first()).toHaveCSS('position', 'absolute');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.locator('.more-topics-btn').click();
  const input = page.locator('.topics-popover input');
  await input.click();
  await input.fill('Memory');
  await page.locator('.popover-topic-item', {hasText:'Memory'}).first().click();
  await expect(page.locator('.topics-popover')).toHaveCount(0);
  await page.goto('/guestbook/');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.wall-view-switch')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
