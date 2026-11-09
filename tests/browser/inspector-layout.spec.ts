import { test, expect } from '@playwright/test';
import path from 'node:path';

for (const kind of ['image', 'video', 'audio']) {
  test(`${kind}: inspector scrolls at preview height without pushing timeline away`, async ({ page }) => {
    page.on('dialog', dialog => dialog.accept());
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('about:blank');
      await page.goto(`/#${kind}`);
      const preview = page.locator('.preview-panel');
      const inspector = page.locator('.inspector');
      for (const loaded of [false, true]) {
        if (loaded) {
          await page.locator('input[type=file]').setInputFiles(path.resolve('tests/fixtures', kind === 'image' ? 'image.png' : kind === 'video' ? 'video.mp4' : 'voice.wav'));
          await expect(page.locator('.asset-row')).toHaveCount(1);
        }
        await expect.poll(async () => Math.abs((await preview.boundingBox())!.height - (await inspector.boundingBox())!.height), { message: `${kind}, ${width}px, loaded=${loaded}` }).toBeLessThanOrEqual(2);
        if (kind !== 'image') {
          await expect.poll(() => page.evaluate(() => {
            const timeline = document.querySelector('.timeline')!.getBoundingClientRect(), preview = document.querySelector('.preview-panel')!.getBoundingClientRect();
            return timeline.y - preview.bottom;
          })).toBe(12);
          if (width <= 860) expect(await page.evaluate(() => document.querySelector('.inspector')!.getBoundingClientRect().y > document.querySelector('.timeline')!.getBoundingClientRect().y)).toBe(true);
        }
        const magnet = page.getByRole('button', { name: 'Magnet', exact: true });
        expect((await magnet.innerText()).trim()).toBe('');
        await expect(magnet).toHaveAttribute('title', /Magnet/);
        if (kind !== 'image') {
          const play = page.getByRole('button', { name: 'Play', exact: true });
          expect((await play.innerText()).trim()).toBe('');
          await expect(play).toHaveAttribute('title', /Play/);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
      // Export has long explanatory text on all three editors. It must remain reachable locally.
      await page.getByRole('radio', { name: 'Export', exact: true }).click();
      const scroll = inspector.locator('.inspector-scroll');
      await expect(scroll).toHaveCSS('overflow-y', 'auto');
      await scroll.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => scrollY);
      await scroll.hover();
      if (await scroll.evaluate(el => el.scrollHeight > el.clientHeight)) {
        await page.mouse.wheel(0, 150);
        await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        expect(await page.evaluate(() => scrollY)).toBe(before);
      }
      await page.getByRole('radio', { name: 'Edit', exact: true }).click();
      if (kind !== 'image') {
        await expect(inspector.getByRole('button', { name: 'Split at playhead', exact: true })).toBeVisible();
        await expect(inspector.getByRole('button', { name: 'Delete clip', exact: true })).toBeVisible();
        await expect(preview.getByRole('button', { name: 'Delete clip', exact: true })).toHaveCount(0);
      }
      if (kind === 'video') {
        await expect(inspector.getByLabel('Frame format', { exact: true })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Local media tools', exact: true }).getByLabel('Frame format', { exact: true })).toHaveCount(0);
      }
      await page.screenshot({ path: path.resolve(`validation/qa-layout-${kind}-${width}.png`), fullPage: true });
    }
  });
}

for (const kind of ['video', 'audio']) test(`${kind}: preview and initial timeline tracks fit together on desktop and narrow screens`, async ({ page }) => {
  for (const viewport of [{width:1440,height:900},{width:1280,height:800},{width:1024,height:768},{width:768,height:900},{width:390,height:844},{width:320,height:720}]) {
    await page.goto('about:blank');
    await page.setViewportSize(viewport);
    await page.goto(`/#${kind}`);
    await page.locator('input[type=file]').setInputFiles(path.resolve('tests/fixtures', kind === 'video' ? 'video.mp4' : 'voice.wav'));
    await expect(page.locator('.timeline-clip')).toHaveCount(kind === 'video' ? 2 : 1);
    await page.evaluate(() => window.scrollTo(0, 0));
    const preview = (await page.locator('.preview-panel').boundingBox())!, timeline = (await page.locator('.timeline').boundingBox())!;
    expect(preview.y).toBeGreaterThanOrEqual(0);
    expect(timeline.y + timeline.height, `${kind} ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(viewport.height);
    await expect(page.locator('.inspector').getByRole('button',{name:'Delete clip',exact:true})).toHaveCount(1);
    await expect(page.locator('.preview-panel').getByRole('button',{name:'Delete clip',exact:true})).toHaveCount(0);
  }
});

test('portrait output resize updates inspector height and keyboard focus reveals scrolled settings', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#image');
  await page.locator('input[type=file]').setInputFiles(path.resolve('tests/fixtures/image.png'));
  await page.getByRole('radio', { name: 'Export', exact: true }).click();
  for (const [label, value] of [['Output width (px)', '320'], ['Output height (px)', '640']]) {
    await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByLabel(label, { exact: true }).blur();
  }
  await expect.poll(async () => Math.abs((await page.locator('.preview-panel').boundingBox())!.height - (await page.locator('.inspector').boundingBox())!.height)).toBeLessThanOrEqual(2);
  await page.getByRole('radio', { name: 'Edit', exact: true }).click();
  await page.getByText('Source crop area', { exact: true }).click();
  const last = page.getByLabel('Crop height (%)', { exact: true });
  await last.focus();
  await page.keyboard.press('Tab');
  const rect = (await last.boundingBox())!, inspector = (await page.locator('.inspector').boundingBox())!;
  expect(rect.y).toBeGreaterThanOrEqual(inspector.y);
  expect(rect.y + rect.height).toBeLessThanOrEqual(inspector.y + inspector.height);
});
