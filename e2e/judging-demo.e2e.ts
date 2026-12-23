// 심사 시연 순서(AF-4, D-038에서 발표 대본 하나로 합침): docs/scenarios.md "심사 시연 순서" 표를 읽어 그 순서대로 열고, 마지막 칸의 `값`이 모두 화면에 있는지 본다.
// 표가 엔진 결과와 어긋나면 여기서 실패한다(값은 표에서만 고친다).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { prepare, ready } from './helpers';

interface Row {
  order: number;
  path: string;
  values: string[];
}

function demoRows(): Row[] {
  const doc = readFileSync(join(process.cwd(), 'docs/scenarios.md'), 'utf8');
  const start = doc.indexOf('## 심사 시연 순서');
  // 표가 있는 부분만: 아래 작은 절(시간이 남으면 · 휴대폰 그림)의 표는 읽지 않는다
  const section = doc.slice(start, start + 4 + doc.slice(start + 4).search(/\n#{2,3} /));
  return section
    .split('\n')
    .filter((l) => /^\| \d+ \|/.test(l))
    .map((l) => {
      const cells = l.split('|').map((c) => c.trim());
      return { order: Number(cells[1]), path: cells[2].replace(/`/g, ''), values: [...cells[4].matchAll(/`([^`]+)`/g)].map((m) => m[1]) };
    });
}

test.beforeEach(async ({ page }) => prepare(page));

test('심사 시연 순서: docs/scenarios.md 표의 값이 순서대로 화면에 보인다', async ({ page }) => {
  test.setTimeout(120_000);
  const rows = demoRows();
  expect(rows.map((r) => r.order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  for (const r of rows) {
    await page.goto(r.path);
    await ready(page);
    const main = page.locator('main').first();
    if (r.path === '/') await page.locator('[data-landing-hero]').waitFor();
    if (r.path === '/change') await main.locator('select').filter({ has: page.locator('option[value="dept-convergence-security"]') }).first().selectOption('dept-convergence-security');
    if (r.path === '/timetable') await main.getByRole('button', { name: '추천 시간표로 채우기' }).click();
    // 화면에 보이는 글(innerText, 칸 사이 띄어쓰기 포함)로 본다
    for (const v of r.values) await expect.poll(async () => (await main.innerText()).replace(/\s+/g, ' '), { message: `${r.order}. ${r.path}: ${v}` }).toContain(v);
  }
});
