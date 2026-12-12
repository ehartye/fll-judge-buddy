import { expect, test, type Download, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

interface PageDiagnostics {
  consoleErrors: string[];
  pageErrors: string[];
}

function trackDiagnostics(page: Page): PageDiagnostics {
  const diagnostics: PageDiagnostics = {
    consoleErrors: [],
    pageErrors: [],
  };

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      diagnostics.consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    diagnostics.pageErrors.push(err.message);
  });

  return diagnostics;
}

function assertNoRuntimeErrors(diagnostics: PageDiagnostics): void {
  expect(diagnostics.consoleErrors, 'Expected zero console.error messages').toEqual([]);
  expect(diagnostics.pageErrors, 'Expected zero uncaught page errors').toEqual([]);
}

async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Expected no horizontal overflow (scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth})`
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function maybeCaptureViewportScreenshot(page: Page, filename: string): Promise<void> {
  const screenshotDir = process.env.CAPTURE_SCREENSHOT_DIR;
  if (!screenshotDir) {
    return;
  }
  await page.screenshot({
    path: path.join(screenshotDir, filename),
    fullPage: true,
  });
}

async function openWorkspaceTab(
  page: Page,
  target: 'notes' | 'questions' | 'rubrics' | 'sources'
): Promise<void> {
  const patterns: Record<typeof target, RegExp> = {
    notes: /^notes$/i,
    questions: /^(seed\s+)?questions$/i,
    rubrics: /^rubrics(\s*&\s*scoring)?$/i,
    sources: /^(season\s*&\s*)?sources$/i,
  };

  const tab = page.getByRole('tab', { name: patterns[target] }).first();
  if ((await tab.count()) > 0 && (await tab.isVisible())) {
    await tab.click();
    return;
  }

  const navButton = page
    .locator('nav, [role="tablist"]')
    .getByRole('button', { name: patterns[target] })
    .first();
  if ((await navButton.count()) > 0 && (await navButton.isVisible())) {
    await navButton.click();
  }
}

async function readDownloadText(download: Download): Promise<string> {
  const filePath = await download.path();
  if (filePath) {
    return readFile(filePath, 'utf8');
  }
  const stream = await download.createReadStream();
  if (!stream) {
    throw new Error(`Unable to read downloaded file: ${download.suggestedFilename()}`);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

function parseClockSeconds(mmss: string): number {
  const match = mmss.match(/(\d{2}):(\d{2})/);
  if (!match) {
    throw new Error(`Unexpected clock format: "${mmss}"`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

async function readTimerClock(header: Locator): Promise<string> {
  const text = (await header.innerText()) || '';
  const match = text.match(/\b\d{2}:\d{2}\b/);
  if (!match) {
    throw new Error(`Could not locate MM:SS clock in header text: ${text}`);
  }
  return match[0];
}

test.describe('FLL Judge Buddy — 2026–2027 BIOGLOW Acceptance Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e-initialized')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('e2e-initialized', '1');
      }
    });
  });

  test('renders cleanly across desktop, tablet, and mobile viewports with zero errors and no horizontal overflow', async ({
    page,
  }) => {
    const diagnostics = trackDiagnostics(page);

    // 1. Desktop (1280x800)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./');
    await expect(page.getByRole('banner').first()).toBeVisible();
    await expect(page.getByText(/02:00/)).toBeVisible();
    await expect(page.getByText(/Team Welcome/i).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await maybeCaptureViewportScreenshot(page, 'desktop-1280x800.png');

    // 2. Tablet (768x1024) — 4-tab view switcher
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page);
    for (const tab of ['notes', 'questions', 'rubrics', 'sources'] as const) {
      await openWorkspaceTab(page, tab);
      await assertNoHorizontalOverflow(page);
    }
    await maybeCaptureViewportScreenshot(page, 'tablet-768x1024.png');

    // 3. Mobile (390x844) — compact sticky timer header <= 180px & 4-tab switcher
    await page.setViewportSize({ width: 390, height: 844 });
    const header = page.locator('header').first();
    await expect(header).toBeVisible();
    const headerBox = await header.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(headerBox!.height, 'Compact mobile sticky timer header must be <= 180px').toBeLessThanOrEqual(
      180
    );

    await expect(page.getByRole('button', { name: /^(start|resume)$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /next/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /reset phase/i })).toBeVisible();

    for (const tab of ['notes', 'questions', 'rubrics', 'sources'] as const) {
      await openWorkspaceTab(page, tab);
      await assertNoHorizontalOverflow(page);
    }
    await openWorkspaceTab(page, 'questions');
    await maybeCaptureViewportScreenshot(page, 'mobile-390x844.png');

    assertNoRuntimeErrors(diagnostics);
  });

  test('timer controls: Start, live countdown, Pause, Reset Phase, Next/Prev Phase, and two-step Reset Session', async ({
    page,
  }) => {
    const diagnostics = trackDiagnostics(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./');

    const header = page.locator('header').first();
    await expect(header).toContainText('Team Welcome');
    await expect(header).toContainText('02:00');

    // Start and verify countdown ticks down
    await page.getByRole('button', { name: /^(start|resume)$/i }).click();
    await expect(async () => {
      const clock = await readTimerClock(header);
      expect(parseClockSeconds(clock)).toBeLessThan(120);
    }).toPass({ timeout: 5000 });

    // Pause and verify clock stops advancing
    await page.getByRole('button', { name: /^pause$/i }).click();
    const pausedClock = await readTimerClock(header);
    await page.waitForTimeout(1400);
    expect(await readTimerClock(header)).toBe(pausedClock);

    // Reset Phase returns active phase to 02:00
    await page.getByRole('button', { name: /reset phase/i }).click();
    await expect(header).toContainText('02:00');

    // Next Phase -> Innovation Project: Team Presentation (05:00)
    await page.getByRole('button', { name: /next/i }).click();
    await expect(header).toContainText('Innovation Project: Team Presentation');
    await expect(header).toContainText('05:00');

    // Prev Phase -> Team Welcome (02:00)
    await page.getByRole('button', { name: /prev/i }).click();
    await expect(header).toContainText('Team Welcome');
    await expect(header).toContainText('02:00');

    // Advance past Phase 1 and verify two-step Reset Session confirmation
    await page.getByRole('button', { name: /next/i }).click();
    await expect(header).toContainText('Innovation Project: Team Presentation');
    await page.getByRole('button', { name: /reset session/i }).click();
    const confirmResetBtn = page.getByRole('button', { name: /confirm reset/i });
    await expect(confirmResetBtn).toBeVisible();
    await confirmResetBtn.click();

    await expect(header).toContainText('Team Welcome');
    await expect(header).toContainText('02:00');
    assertNoRuntimeErrors(diagnostics);
  });

  test('seed questions: 2026-2027 BIOGLOW questions render, filter cleanly, and Asked toggle persists across reload', async ({
    page,
  }) => {
    const diagnostics = trackDiagnostics(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./');

    await openWorkspaceTab(page, 'questions');

    const ipQuestionText =
      'Describe the problem you were trying to solve and how it connects to the project prompt.';
    const rdQuestionText = 'How did your team decide which missions to work on?';
    const cvQuestionText = 'Describe the toughest challenge your team faced and how you overcame it.';

    await expect(page.getByText(ipQuestionText)).toBeVisible();
    await expect(page.getByText(rdQuestionText)).toBeVisible();
    await expect(page.getByText(cvQuestionText)).toBeVisible();

    // Filter by search input
    const searchInput = page.getByRole('searchbox', { name: /search/i });
    await expect(searchInput).toBeVisible();
    await searchInput.fill('missions');
    await expect(page.getByText(rdQuestionText)).toBeVisible();
    await expect(page.getByText(ipQuestionText)).toBeHidden();

    // Clear search and toggle Asked on the Robot Design question
    await searchInput.fill('');
    await expect(page.getByText(ipQuestionText)).toBeVisible();

    const askedButtonSelector = page.getByRole('button', { name: /asked/i });
    const rdCard = page
      .locator('article, li, section, div')
      .filter({ hasText: rdQuestionText })
      .filter({ has: askedButtonSelector })
      .last();
    const askedButton = rdCard.getByRole('button', { name: /asked/i }).first();
    await expect(askedButton).toHaveAttribute('aria-pressed', 'false');
    await askedButton.click();
    await expect(askedButton).toHaveAttribute('aria-pressed', 'true');

    // Reload and verify Asked state persists in localStorage
    await page.reload();
    await openWorkspaceTab(page, 'questions');
    const reloadedCard = page
      .locator('article, li, section, div')
      .filter({ hasText: rdQuestionText })
      .filter({ has: askedButtonSelector })
      .last();
    await expect(reloadedCard.getByRole('button', { name: /asked/i }).first()).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    assertNoRuntimeErrors(diagnostics);
  });

  test('rubrics & sources: Innovation Project + Robot Design rows, CV x2 badges, Exceeds comment prompt, and 2026-2027 official citations', async ({
    page,
  }) => {
    const diagnostics = trackDiagnostics(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./');

    // Rubrics & Scoring tab
    await openWorkspaceTab(page, 'rubrics');
    await expect(page.getByText(/Innovation Project/i).first()).toBeVisible();
    await expect(page.getByText(/Robot Design/i).first()).toBeVisible();
    expect(await page.getByText(/CV\s*[×x]2/i).count()).toBeGreaterThanOrEqual(10);

    // Score level 4 (Exceeds) on first Innovation Project row and verify required comment prompt + subtotal
    const exceedsBtnSelector = page.getByRole('button', { name: /^4\b|exceeds/i });
    const firstRow = page
      .locator('article, section, tr, li, div')
      .filter({ hasText: 'Clear definition of the problem' })
      .filter({ has: exceedsBtnSelector })
      .last();
    await firstRow.getByRole('button', { name: /^4\b|exceeds/i }).first().click();

    await expect(page.getByText(/4\s*\/\s*40/).first()).toBeVisible();
    const exceedsPrompt = page
      .getByRole('textbox', { name: /exceed|how has the team exceeded/i })
      .or(page.getByPlaceholder(/exceed/i))
      .first();
    await expect(exceedsPrompt).toBeVisible();
    await exceedsPrompt.fill('Consulted three local stream biologists and prototyped sensor.');
    await expect(exceedsPrompt).toHaveValue(
      'Consulted three local stream biologists and prototyped sensor.'
    );

    // Season & Sources tab
    await openWorkspaceTab(page, 'sources');
    await expect(page.getByText(/BIOGLOW/i).first()).toBeVisible();
    await expect(page.getByText(/CANOPY/i).first()).toBeVisible();
    await expect(
      page.locator(
        'a[href="https://firstinspires.blob.core.windows.net/fll/challenge/2026-27/fll-challenge-bioglow-rubrics-color.pdf"]'
      )
    ).toBeVisible();
    await expect(
      page.locator(
        'a[href="https://firstinspires.blob.core.windows.net/fll/challenge/2026-27/fll-challenge-bioglow-judging-session-flowchart.pdf"]'
      )
    ).toBeVisible();

    assertNoRuntimeErrors(diagnostics);
  });

  test('note taker: multi-team isolation, localStorage reload persistence, and .md/.txt/.json downloads', async ({
    page,
  }) => {
    const diagnostics = trackDiagnostics(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('./');

    await openWorkspaceTab(page, 'notes');

    // Fill Team 1 metadata & notes
    await page.getByRole('textbox', { name: /team\s*(#|number)/i }).fill('12345');
    await page.getByRole('textbox', { name: /team name/i }).fill('Bioluminescent Bots');
    await page.getByRole('textbox', { name: /judging room|room/i }).fill('Canopy Room B');
    await page
      .getByRole('textbox', { name: /general/i })
      .first()
      .fill('Friendly team, smooth setup, confident speakers.');
    await page
      .getByRole('textbox', { name: /innovation project/i })
      .first()
      .fill('Rainforest amphibian acoustic monitor.');

    // Also set one rubric score for Team 1
    await openWorkspaceTab(page, 'rubrics');
    const accomplishedBtnSelector = page.getByRole('button', { name: /^3\b|accomplished/i });
    const problemRow = page
      .locator('article, section, tr, li, div')
      .filter({ hasText: 'Clear definition of the problem' })
      .filter({ has: accomplishedBtnSelector })
      .last();
    await problemRow.getByRole('button', { name: /^3\b|accomplished/i }).first().click();

    // Create Team 2 and verify isolation
    await page.getByRole('button', { name: /\+?\s*new team/i }).click();
    await expect(page.getByRole('textbox', { name: /team\s*(#|number)/i })).toHaveValue('');
    await expect(page.getByRole('textbox', { name: /team name/i })).toHaveValue('');
    await page.getByRole('textbox', { name: /team\s*(#|number)/i }).fill('67890');
    await page.getByRole('textbox', { name: /team name/i }).fill('Canopy Coders');

    // Switch back to Team 1
    const teamSelector = page.getByRole('combobox', { name: /active team|select team|team/i }).first();
    if ((await teamSelector.count()) > 0 && (await teamSelector.isVisible())) {
      const options = await teamSelector.locator('option').allInnerTexts();
      const team1Option = options.find((text) => text.includes('12345'));
      expect(team1Option).toBeTruthy();
      await teamSelector.selectOption({ label: team1Option! });
    } else {
      await page.getByRole('button', { name: /12345/ }).first().click();
    }

    await expect(page.getByRole('textbox', { name: /team\s*(#|number)/i })).toHaveValue('12345');
    await expect(page.getByRole('textbox', { name: /team name/i })).toHaveValue('Bioluminescent Bots');

    // Reload browser and confirm Team 1 notes, metadata & rubric score persist
    await page.reload();
    await openWorkspaceTab(page, 'notes');
    await expect(page.getByRole('textbox', { name: /team\s*(#|number)/i })).toHaveValue('12345');
    await expect(page.getByRole('textbox', { name: /team name/i })).toHaveValue('Bioluminescent Bots');
    await expect(page.getByRole('textbox', { name: /judging room|room/i })).toHaveValue('Canopy Room B');
    await expect(page.getByRole('textbox', { name: /general/i }).first()).toHaveValue(
      'Friendly team, smooth setup, confident speakers.'
    );
    await expect(page.getByRole('textbox', { name: /innovation project/i }).first()).toHaveValue(
      'Rainforest amphibian acoustic monitor.'
    );

    await openWorkspaceTab(page, 'rubrics');
    await expect(page.getByText(/3\s*\/\s*40/).first()).toBeVisible();

    // Verify real browser downloads for .md, .txt, and .json
    const mdDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export.*\.md|markdown/i }).click();
    const mdDownload = await mdDownloadPromise;
    expect(mdDownload.suggestedFilename()).toBe('fll-bioglow-12345-Bioluminescent-Bots-notes.md');
    const mdContent = await readDownloadText(mdDownload);
    expect(mdContent).toContain('12345');
    expect(mdContent).toContain('Bioluminescent Bots');
    expect(mdContent).toContain('2026-2027 FLL Challenge BIOGLOW');
    expect(mdContent).toContain('Rainforest amphibian acoustic monitor.');

    const txtDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export.*\.txt|plain\s*text|\btxt\b/i }).click();
    const txtDownload = await txtDownloadPromise;
    expect(txtDownload.suggestedFilename()).toBe('fll-bioglow-12345-Bioluminescent-Bots-notes.txt');
    const txtContent = await readDownloadText(txtDownload);
    expect(txtContent).toContain('12345');
    expect(txtContent).toContain('Bioluminescent Bots');
    expect(txtContent).toContain('Canopy Room B');

    const jsonDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export.*\.json|\bjson\b/i }).click();
    const jsonDownload = await jsonDownloadPromise;
    expect(jsonDownload.suggestedFilename()).toBe('fll-bioglow-12345-Bioluminescent-Bots-notes.json');
    const jsonContent = await readDownloadText(jsonDownload);
    const parsed = JSON.parse(jsonContent);
    expect(parsed.season).toBe('2026-2027 BIOGLOW');
    expect(parsed.team.teamNumber).toBe('12345');
    expect(parsed.team.teamName).toBe('Bioluminescent Bots');
    expect(parsed.team.sections.innovationProject).toBe('Rainforest amphibian acoustic monitor.');

    assertNoRuntimeErrors(diagnostics);
  });
});
