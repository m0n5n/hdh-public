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
    if (r.path === '/timetable') await main.getByRole('button', { name: '이대로 쓰기' }).click();
    if (r.path === '/#lee/roadmap') {
      // 로드맵 차례(AM-4): 고칠 점 한 줄 → 단추 한 번 → 못 고른 칸 하나 채우기 → 막대가 찬다. 표의 "할 일" 칸에 적은 전 값부터 본다
      const text = async () => (await main.innerText()).replace(/\s+/g, ' ');
      await expect.poll(text).toContain('아직 과목을 고르지 않은 칸 12개(33학점)');
      expect(await text()).toContain('교양 16/31');
      await main.getByRole('button', { name: '첫 칸 고르기' }).click();
      await page.locator('[data-pick-course]').first().click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    // 화면에 보이는 글(innerText, 칸 사이 띄어쓰기 포함)로 본다
    for (const v of r.values) await expect.poll(async () => (await main.innerText()).replace(/\s+/g, ' '), { message: `${r.order}. ${r.path}: ${v}` }).toContain(v);
  }
});
