// 학과 단일전공(D-065): 처음 온 사람이 학과 이름으로 찾아 누르면 학과 전공만으로 시작한다(간단히 보기).
import { expect, test } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

for (const [name, id] of [['융합보안학과', 'dept-convergence-security'], ['AI응용학과', 'dept-crecon-2779']] as const) {
  test(`${name}: 이름으로 찾아 누르면 제2전공 없이 시작하고, 원하면 더한다`, async ({ page }) => {
    await prepare(page, { simple: true });
    await page.goto('/explore');
    await ready(page);
    await page.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill(name);
    await page.locator('[data-pair-found] [data-partner]').first().click();
    await expect(page).toHaveURL(new RegExp(`a=${id}&b=none$`));
    const start = page.locator('[data-pair-start]');
    await expect(start).toContainText('학과 전공만으로 졸업할 수 있어요');
    await expect(start).not.toContainText('+');
    await expect(page.locator('[data-pair-picks]')).toHaveCount(0);
    await noHorizontalScroll(page);
    expect(await axe(page)).toEqual([]);
    await start.getByRole('button', { name: '제2전공 더하기' }).click();
    await page.getByLabel('제2트랙', { exact: true }).selectOption('track-bigdata');
    await expect(start).toContainText(`${name} + 빅데이터트랙`);
    await page.getByLabel('제2트랙', { exact: true }).selectOption('none');
    await start.locator('[data-pair-make] button').last().click();
    await expect(page).toHaveURL(/\/roadmap$/);
  });
}
