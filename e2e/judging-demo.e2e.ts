// 심사 시연 순서(AF-4, D-038에서 발표 대본 하나로 합침): docs/scenarios.md "심사 시연 순서" 표를 읽어 그 순서대로 열고, "보이는 값" 칸의 `값`이 모두 화면에 있는지 본다.
// 표가 엔진 결과와 어긋나면 여기서 실패한다(값은 표에서만 고친다).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { placeFirst, prepare, ready } from './helpers';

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

test.describe('간단히 보기(처음 온 사람의 기본)에서', () => {
test.beforeEach(async ({ page }) => prepare(page, { simple: true }));
test('심사 시연 순서: docs/scenarios.md 표의 값이 순서대로 화면에 보인다', async ({ page }) => {
  test.setTimeout(120_000);
  const rows = demoRows();
  expect(rows.map((r) => r.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  for (const r of rows) {
    // 1~4번은 한 흐름: 주소를 치지 않고 단추로 넘어간다(고른 두 트랙이 빈 로드맵으로 이어지는지 본다)
    if (r.order === 2) await page.locator('[data-landing-pairs]').click();
    else if (r.order === 3) await page.getByRole('button', { name: '이 조합으로 로드맵 짜기' }).click();
    else if (r.order === 4) {
      await page.locator('[data-tray-fill]').click();
      await expect(page.locator('[data-board-term]')).toHaveCount(1);
      await page.locator('[data-view-full]').click();
    }
    else await page.goto(r.path);
    if (r.order >= 2 && r.order <= 4) await page.waitForURL(new RegExp(`${r.path}(\\?|$)`));
    await ready(page);
    const main = page.locator('main').first();
    if (r.path === '/explore') {
      // 하고 싶은 일부터 찾는다(D-058): 찾은 조합을 누르면 두 트랙과 목표가 함께 정해진다
      await main.getByLabel('진로 · 학과 · 트랙 이름으로 찾기').fill('글로벌 데이터');
      await main.locator('[data-pair-found]').getByRole('button', { name: /글로벌비즈니스트랙 \+ 산업공학트랙/ }).click();
    }
    if (r.path === '/change') await main.locator('select').filter({ has: page.locator('option[value="dept-convergence-security"]') }).first().selectOption('dept-convergence-security');
    if (r.path === '/consult') {
      // 원문에 있는 질문 하나, 없는 질문 하나
      await main.getByRole('button', { name: '재수강은 몇 학점까지 돼요?' }).click();
      await expect(main.locator('[data-ask-answer="source"]')).toBeVisible();
      await main.locator('#ask-input').fill('노동경제학은 두 트랙 다 인정돼요?');
      await main.getByRole('button', { name: '보내기' }).click();
      await expect(main.locator('[data-ask-answer="none"] [data-ask-draft]')).toBeVisible();
    }
    if (r.order === 3) {
      // 필수 교양 세 과목이 든 1학년 1학기 상자 하나만 있고, 첫 과목을 놓으면 더 넣을 학점이 준다(D-088)
      const placed = main.locator('[data-board-term] [data-course-name]');
      await expect(placed).toHaveCount(3);
      const left = main.locator('[data-simple="left"]');
      const before = await left.innerText();
      // 첫 칸은 선필교(인문학): 놓으면 그 영역의 과목을 고른다
      await placeFirst(page);
      await expect(page.getByRole('dialog').getByRole('button', { name: '인문학', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('dialog').locator('[data-pick-course]').first().click();
      await expect(placed).toHaveCount(4);
      await expect.poll(() => left.innerText()).not.toEqual(before);
    }
    // 화면에 보이는 글(innerText, 칸 사이 띄어쓰기 포함)로 본다
    for (const v of r.values) await expect.poll(async () => (await main.innerText()).replace(/\s+/g, ' '), { message: `${r.order}. ${r.path}: ${v}` }).toContain(v);
  }
});
});

test.describe('시간이 남으면', () => {
test.beforeEach(async ({ page }) => prepare(page));
test('시간이 남으면: 시간표 추천을 그대로 쓰면 6과목 18학점', async ({ page }) => {
  await page.goto('/#song/timetable');
  await ready(page);
  const main = page.locator('main').first();
  await main.getByRole('button', { name: '이대로 쓰기' }).click();
  await expect(main).toContainText('6과목 18학점을 놓았어요');
});

test('시간이 남으면: 1학년 이새로이의 못 고른 칸 하나를 채우면 교양 막대가 찬다', async ({ page }) => {
  await page.goto('/#lee/roadmap');
  await ready(page);
  const main = page.locator('main').first();
  const text = async () => (await main.innerText()).replace(/\s+/g, ' ');
  await expect.poll(text).toContain('아직 과목을 고르지 않은 칸 12개(33학점)');
  expect(await text()).toContain('교양 16/31');
  await main.getByRole('button', { name: '첫 칸 고르기' }).click();
  await page.locator('[data-pick-course]').first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(text).toContain('아직 과목을 고르지 않은 칸 11개(30학점)');
  expect(await text()).toContain('교양 19/31');
});
});
