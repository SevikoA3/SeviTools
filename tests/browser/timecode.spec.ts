import { test, expect } from '@playwright/test';
import path from 'node:path';

for (const kind of ['video', 'audio']) {
  test(`${kind}: compact borderless playhead edits timecode and retains millisecond seek precision`, async ({ page }) => {
    await page.goto(`/#${kind}`);
    const time = page.getByRole('textbox', { name: 'Playhead (HH:MM:SS)', exact: true });
    await expect(time).toHaveValue('00:00:00');
    await expect(time).toBeDisabled();
    await page.locator('input[type=file]').setInputFiles(path.resolve('tests/fixtures', kind === 'video' ? 'video.mp4' : 'voice.wav'));
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const style = await time.evaluate(el => ({ border: getComputedStyle(el).borderTopWidth, width: el.getBoundingClientRect().width, font: parseFloat(getComputedStyle(el).fontSize), scroll: el.scrollWidth, client: el.clientWidth }));
      expect(style.border).toBe('0px');
      expect(style.width).toBeLessThan(110);
      expect(style.width).toBeGreaterThanOrEqual(style.font * 4.8);
      await time.fill('00:00:01.296');
      await time.press('Enter');
      await expect(time).toHaveValue('00:00:01.296');
      await expect(page.getByRole('slider', { name: 'Seek timeline', exact: true })).toHaveValue('1.296');
      expect(await time.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await time.fill('2.5');
      await time.blur();
      await expect(time).toHaveValue('00:00:02.500');
      await time.fill('00:00:80');
      await time.press('Enter');
      await expect(time).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByRole('slider', { name: 'Seek timeline', exact: true })).toHaveValue('2.5');
      await time.focus();
      await time.press('Escape');
      await expect(time).toHaveValue('00:00:02.500');
      await time.fill('00:10:00');
      await time.blur();
      await expect(time).toHaveValue(kind === 'video' ? '00:00:18' : '00:00:06');
      await time.fill('0');
      await time.press('Enter');
      await expect(time).toHaveValue('00:00:00');
      await time.focus();
      expect(await time.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect.poll(() => page.getByRole('slider', { name: 'Seek timeline', exact: true }).inputValue()).not.toBe('0');
    await time.focus();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    await time.fill('00:00:01');
    await time.press('Enter');
    await expect(time).toHaveValue('00:00:01');
  });
}
