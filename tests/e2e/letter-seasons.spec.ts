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

test('home layered window study supports seasons, unified immersive mode, 3 desk props and clean hero', async ({
  page,
}, info) => {
  await page.goto('/zh/');
  const hero = page.locator('.window-cinema-hero');
  await expect(hero).toBeVisible();

  // Abrupt signature line and window white fox prop are completely removed
  await expect(page.locator('.hero-signature-flourish')).toHaveCount(0);
  await expect(hero.locator('.hero-signature > i[aria-hidden="true"]')).toHaveText(['✦', '✦']);
  const gapDifference = await hero.locator('.hero-signature').evaluate(el => {
    const [left, name, right] = Array.from(el.children, node => node.getBoundingClientRect());
    return Math.abs((name.left - left.right) - (right.left - name.right));
  });
  expect(gapDifference).toBeLessThan(1);
  await expect(page.locator('.prop-window-fox')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-motion-tier', 'immersive');

  // Consolidated single anonymous login invitation on home
  await expect(page.locator('.locked-panel')).toHaveCount(1);

  // Switch to Spring blossoms for day showcase
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('eugene-action', { detail: 'season:spring' })),
  );
  await expect(page.locator('html')).toHaveAttribute('data-season', 'spring');
  await page.screenshot({ path: `test-results/showcase-home-day-${info.project.name}.png` });

  // Brass desk lamp toggles day/night
  const wasDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.locator('.prop-desk-lamp').click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
    .toBe(!wasDark);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `test-results/showcase-home-night-${info.project.name}.png` });

  // Switch across all 4 seasons and check seasonal branches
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

  // Season popover no longer exposes motion-tier selector
  await page.locator('.season-pill-trigger').click();
  await expect(page.locator('.env-studio-popover')).toBeVisible();
  await expect(page.locator('.env-tier-list')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Desk books -> Cloud Library (/zh/reading/)
  await page.locator('.prop-desk-books').click();
  await expect(page).toHaveURL('/zh/reading/');

  // Return home and test desk letters -> Time Post Office (/zh/updates/)
  await page.goto('/zh/');
  await page.locator('.prop-desk-letters').click();
  await expect(page).toHaveURL('/zh/updates/');
});

test('desk plank, envelope, poem and signature maintain clean separation across viewports & worst-case parallax', async ({
  page,
}) => {
  const cases: [number, number][] = [
    [1440, 900],
    [1366, 768],
    [1280, 720],
    [1025, 701],
    [820, 900],
    [768, 1024],
    [1024, 600],
    [390, 844],
  ];
  for (const [width, height] of cases) {
    await page.setViewportSize({ width, height });
    for (const locale of ['/', '/zh/'] as const) {
      await page.goto(locale);
      await page.evaluate(() => document.fonts.ready);

      const checkClearance = () =>
        page.evaluate(() => {
          const hero = document.querySelector<HTMLElement>('.window-cinema-hero')!;
          const desk = document.querySelector<HTMLElement>('.window-layer-desk')!;
          const plank = document.querySelector<HTMLElement>('.study-desk-plank');
          const letter = document.querySelector<HTMLElement>('.envelope-letter')!;
          const envelope = document.querySelector<HTMLElement>('.hero-envelope')!;
          const quote = document.querySelector<HTMLElement>('.hero h1')!;
          const sig = document.querySelector<HTMLElement>('.hero-signature')!;

          const rHero = hero.getBoundingClientRect();
          const rDesk = desk.getBoundingClientRect();
          const rPlank = plank ? plank.getBoundingClientRect() : null;
          const rLetter = letter.getBoundingClientRect();
          const rEnv = envelope.getBoundingClientRect();
          const rFlap = envelope.querySelector('.envelope-flap')!.getBoundingClientRect();
          const rQuote = quote.getBoundingClientRect();
          const rSig = sig.getBoundingClientRect();

          const overlap = (a: DOMRect, b: DOMRect) =>
            a.width > 0 &&
            a.height > 0 &&
            b.width > 0 &&
            b.height > 0 &&
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

          const activeBox = rPlank && rPlank.height > 0 ? rPlank : rDesk;
          const plankVisible = !!(rPlank && rPlank.height > 0);
          return {
            plankVisible,
            deskVsHeader: overlap(rDesk, document.querySelector('.site-header')!.getBoundingClientRect()),
            deskVsQuote: overlap(rDesk, rQuote),
            deskVsSig: overlap(rDesk, rSig),
            deskVsLetter: overlap(rDesk, rLetter),
            deskVsEnv: overlap(rDesk, rEnv),
            plankVsLetter: plankVisible ? overlap(activeBox, rLetter) : false,
            plankVsEnv: plankVisible ? overlap(activeBox, rEnv) : false,
            flapClearance: rFlap.top - activeBox.bottom,
            deskBottomToLetterTop: Number((rLetter.top - activeBox.bottom).toFixed(1)),
            // When plank is visible on desktop, ensure it sits well above the extracted envelope letter
            deskInHero: rDesk.top >= rHero.top - 2 && rDesk.bottom <= rHero.bottom + 2,
          };
        });

      const rest = await checkClearance();
      expect(rest.deskInHero).toBe(true);
      expect(rest.deskVsHeader, `${width}x${height} ${locale} rest desk vs header`).toBe(false);
      expect(rest.deskVsQuote, `${width}x${height} ${locale} rest desk vs quote`).toBe(false);
      expect(rest.deskVsSig, `${width}x${height} ${locale} rest desk vs signature`).toBe(false);
      expect(rest.deskVsLetter, `${width}x${height} ${locale} rest desk vs letter`).toBe(false);
      expect(rest.deskVsEnv, `${width}x${height} ${locale} rest desk vs envelope`).toBe(false);
      expect(rest.plankVsLetter, `${width}x${height} ${locale} rest plank vs letter`).toBe(false);
      expect(rest.plankVsEnv, `${width}x${height} ${locale} rest plank vs envelope`).toBe(false);

      // Simulated worst-case: letter extracted (--letter-open: 1, --garden-zoom: 1) + max downward parallax (--cam-y: 1)
      await page.evaluate(() => {
        const hero = document.querySelector<HTMLElement>('.window-cinema-hero')!;
        const env = document.querySelector<HTMLElement>('.hero-envelope')!;
        hero.style.setProperty('--cam-y', '1');
        env.style.setProperty('--letter-open', '1');
        env.style.setProperty('--garden-zoom', '1');
      });
      await page.waitForTimeout(80);
      const worst = await checkClearance();
      expect(worst.deskVsQuote, `${width}x${height} ${locale} worst desk vs quote`).toBe(false);
      expect(worst.deskVsSig, `${width}x${height} ${locale} worst desk vs signature`).toBe(false);
      expect(worst.deskVsLetter, `${width}x${height} ${locale} worst desk vs letter`).toBe(false);
      expect(worst.plankVsLetter, `${width}x${height} ${locale} worst plank vs letter`).toBe(false);
      if (worst.plankVisible) {
        expect(
          worst.deskBottomToLetterTop,
          `${width}x${height} ${locale} plank clearance above open letter`,
        ).toBeGreaterThanOrEqual(16);
        expect(worst.flapClearance, `${width}×${height} ${locale} open flap clearance`).toBeGreaterThanOrEqual(16);
      }
    }
  }
});

test('Agent Research Lab is completely removed while preserving interests, a11y labels and project auth', async ({
  page,
}) => {
  // Home retains the 3 research interest cards without lab entry link
  await page.goto('/zh/');
  await expect(page.locator('#interests .interest-card')).toHaveCount(3);
  await expect(page.locator('#interests')).toContainText('Agent');
  await expect(page.locator('#interests')).toContainText('RSI');
  await expect(page.locator('#interests')).toContainText('PEFT');
  await expect(page.locator('.interest-lab-entry')).toHaveCount(0);

  // Projects pages show clean Projects heading, zero #research-lab, valid aria-labelledby & locked panel
  for (const [url, heading] of [
    ['/zh/projects/', '项目'],
    ['/projects/', 'Projects'],
  ] as const) {
    await page.goto(url);
    await expect(page.locator('#research-lab')).toHaveCount(0);
    await expect(page.locator('.projects-banner h1')).toHaveText(heading);
    await expect(page.locator('.project-card')).toHaveCount(0);
    await expect(page.locator('.locked-panel')).toHaveCount(1);
    const brokenA11y = await page.evaluate(() => {
      return [...document.querySelectorAll('[aria-labelledby]')].filter(el => {
        const ids = (el.getAttribute('aria-labelledby') || '').trim().split(/\s+/);
        return ids.some(id => id && !document.getElementById(id));
      }).length;
    });
    expect(brokenA11y).toBe(0);
  }

  // Signed-in member still sees bespoke themed project rooms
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

test('companion click spawns rate-capped seasonal burst without duplicating global click ripples or firing on drag', async ({
  page,
}, info) => {
  await page.goto('/zh/');
  const petBtn = page.locator('.companion-button');
  await expect(petBtn).toBeVisible();

  // Single click triggers burst and does not paint global .click-effect canvas
  await petBtn.click();
  await expect(page.locator('.companion-burst-layer')).toHaveCount(1);
  await expect(page.locator('.companion-burst')).toHaveCount(1);
  const globalCanvasEmpty = await page.locator('.click-effects').evaluate(async el => {
    await new Promise(requestAnimationFrame);
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const rect = document.querySelector('.companion-button')!.getBoundingClientRect();
    const x = (rect.x + rect.width / 2) * c.width / innerWidth;
    const y = (rect.y + rect.height / 2) * c.height / innerHeight;
    return !ctx.getImageData(x - 64, y - 64, 128, 128).data.some(v => v !== 0);
  });
  expect(globalCanvasEmpty).toBe(true);

  if (info.project.name === 'desktop') {
    await page.screenshot({ path: 'test-results/showcase-companion-burst.png' });
  }

  // Rapid clicks cap active bursts at <= 2 and clean up after timeout
  for (let i = 0; i < 6; i++) {
    await petBtn.click({ force: true });
  }
  const activeCount = await page.locator('.companion-burst').count();
  expect(activeCount).toBeLessThanOrEqual(2);
  await expect.poll(() => page.locator('.companion-burst').count(), { timeout: 2500 }).toBe(0);

  // Dragging and releasing must not trigger a burst
  const box = (await petBtn.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 40, box.y - 30, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.companion-burst')).toHaveCount(0);

  // Pointer cancellation can leave no synthetic click. The keyboard must still work.
  const moved = (await petBtn.boundingBox())!;
  await page.mouse.move(moved.x + moved.width / 2, moved.y + moved.height / 2);
  await page.mouse.down();
  await petBtn.dispatchEvent('pointercancel', { pointerId: 1 });
  await page.mouse.move(5, 5);
  await page.mouse.up();
  await petBtn.press('Enter');
  await expect(page.locator('.companion-burst')).toHaveCount(1);

  // Motion off disables click bursts
  await page.evaluate(() => {
    document.documentElement.dataset.motion = 'off';
  });
  await petBtn.click();
  await expect(page.locator('.companion-burst-layer')).toHaveCount(0);
});

test('system reduced motion takes priority over both motion controls', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-motion-tier', 'static');
  await page.getByRole('button', {name:'Toggle background animation'}).click();
  expect(await root.getAttribute('data-motion')).toBe('off');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('eugene-action', {detail:'motion'})));
  await expect(root).toHaveAttribute('data-motion-tier', 'static');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(root).toHaveAttribute('data-motion-tier', 'immersive');
});

test('command palette replay plays on selection and preserves volume across an interrupted fade', async ({ page }) => {
  await page.unroute('**/opening/scene.json');
  // Keep a handle on the server-rendered player before React hydrates the page.
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const audio = document.getElementById('site-audio');
      if (audio) {
        observer.disconnect();
        (window as any).initialPlayer = audio;
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  await expect(page.locator('.opening-video')).toBeVisible();
  await page.locator('.opening-skip').click();
  const music = page.locator('#site-audio');
  expect(await music.evaluate(el => el === (window as any).initialPlayer)).toBe(true);
  await expect.poll(() => music.evaluate(a => (a as HTMLAudioElement).paused)).toBe(false);
  await page.keyboard.press('Control+k');
  await page.locator('.palette-input input').fill('Replay sunrise');
  await page.getByRole('option', {name: /Replay sunrise opening/}).click();
  await expect(page.locator('html')).toHaveAttribute('data-opening-sound', 'playing');
  await expect(music).toHaveJSProperty('paused', true);
  await music.evaluate(el => {
    const a = el as HTMLAudioElement;
    a.addEventListener('playing', () => {
      a.dataset.targetVolume = '0.5';
      a.volume = 0.5;
    }, {once:true});
  });
  await page.locator('.opening-skip').click();
  await expect(music).toHaveJSProperty('paused', false);
  await expect(music).toHaveAttribute('data-target-volume', '0.5');
  await page.waitForTimeout(250);
  await expect(music).toHaveJSProperty('volume', 0.5);
});

test('real replay triggers unmuted opening soundtrack while respecting userPaused audio and clean route lifecycle', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('401 (Unauthorized)')) {
      errors.push(m.text());
    }
  });

  // Override unblocked scene.json for real replay verification
  await page.unroute('**/opening/scene.json');
  await page.goto('/zh/');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-opening', 'complete');

  // Exercise the actual pause control before replaying.
  const music = page.locator('#site-audio');
  if (await music.evaluate(a => (a as HTMLAudioElement).paused)) {
    await page.locator('.music-toggle').click();
  }
  await expect(page.locator('.music-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.music-toggle').click();
  await expect(music).toHaveAttribute('data-user-paused', '1');

  // Trigger real replay click from Season studio popover
  await page.locator('.season-pill-trigger').click();
  await page.locator('.env-replay-btn').click();
  await expect(page.locator('.opening-scene')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-opening', 'replaying');
  await expect(page.locator('html')).toHaveAttribute('data-opening-sound', 'playing');
  await expect(page.locator('.opening-video')).toHaveJSProperty('muted', false);
  await page.keyboard.press('Escape');
  await expect(page.locator('.opening-scene')).toHaveCount(0);
  // Explicit userPaused stays paused after opening completes
  expect(
    await page.locator('#site-audio').evaluate(a => (a as HTMLAudioElement).paused),
  ).toBe(true);

  // Use client-side navigation so the player and its listeners survive the route changes.
  for (const next of ['/zh/projects/', '/zh/reading/', '/zh/updates/', '/zh/']) {
    const link = next === '/zh/' ? page.locator('.wordmark') : page.locator(`.footer-links a[href="${next}"]`);
    await link.click();
    await expect(page).toHaveURL(next);
    await expect(page.locator('main')).toBeVisible();
    await expect(music).toHaveJSProperty('paused', true);
  }
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(errors).toEqual([]);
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
