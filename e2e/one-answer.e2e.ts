// T-1 "답이 하나로": 홈 내 졸업 계획 3문장 · 자주 묻는 다섯 가지를 홈에서 0~1번 누름에 · 통합 검색 답 카드.
// PC·휴대폰 두 크기에서 돈다(playwright.config.ts).
import { test, expect, type Page } from '@playwright/test';
import { noHorizontalScroll, openTab, openTop, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

const QUESTIONS = ['언제 졸업해요?', '다음 학기 뭐 들어요?', '전공필수 뭐 남았어요?', '트랙 바꾸면 어떻게 돼요?', '비교과 몇 점 남았어요?'] as const;
const ANSWER_ID: Record<(typeof QUESTIONS)[number], string> = {
  '언제 졸업해요?': 'when',
  '다음 학기 뭐 들어요?': 'next',
  '전공필수 뭐 남았어요?': 'required',
  '트랙 바꾸면 어떻게 돼요?': 'change',
  '비교과 몇 점 남았어요?': 'points',
};

async function openSearch(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: /검색/ }).first().click();
  return page.getByRole('dialog', { name: '통합 검색' });
}

test('#song 홈: 답이 하나 — 예상 졸업·이유·2028년 2월에 졸업하려면, 이수 현황·졸업 내비도 같은 값', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  const when = page.locator('[data-answer="when"]');
  await expect(when.getByRole('heading', { level: 1 })).toHaveText('지금 계획이면 2028년 8월 졸업이에요');
  await expect(when).toContainText('정규보다 한 학기 늦어요');
  // D-023(글 줄이기): 늦는 이유 한 줄은 "왜 이렇게 나왔나요?" 안으로 옮겼다(아래에서 눌러 본다)
  await expect(page.locator('[data-plan-summary] [data-why-line]')).toHaveText(/남은 2학기에 18학점씩 들어도 \d+학점이 남아요/);
  await expect(page.locator('[data-plan-summary] [data-way]')).toHaveText('2028년 2월에 졸업하려면 융합보안학과로 바꾸고 계절학기 6학점을 더 들어요');
  // 같은 화면에 다른 졸업 시기를 말하지 않는다(예전: 자동 배치 "계절학기를 쓰면 가능" + 예상 졸업 2029년 2월)
  const main = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  expect(main).not.toMatch(/어려워요 · 계절학기를 쓰면 가능/);
  expect(main).not.toContain('2029년 2월');
  // ③ 지금 할 일 하나(누르면 설명 시트의 바로 가기) + 큰 단추 하나(AM-3: 로드맵 짜기. 못 고른 칸이 있으면 과목 n칸 고르기)
  await expect(page.locator('[data-answer="now"]')).toContainText('트랙변경 신청하기');
  await expect(page.locator('[data-answer="now"]').getByRole('button', { name: '신청 조건 보기' })).toBeVisible();
  // "왜?"(M-4)는 기본 숨김 → 눌러야 보인다
  const whyToggle = page.getByRole('button', { name: '왜 이렇게 나왔나요?' });
  await expect(whyToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('[data-plan-summary] [data-why-line]').first()).toBeHidden();
  await whyToggle.click();
  await expect(page.locator('[data-plan-summary] [data-why-line]').first()).toBeVisible();
  await noHorizontalScroll(page);

  await page.goto('/status#song/status');
  await ready(page);
  await expect(page.locator('[data-main-content]')).toContainText('2028년 8월 졸업');
  await page.goto('/navigate#song/navigate');
  await ready(page);
  await expect(page.getByText(/2028년 8월에 졸업해요/).first()).toBeVisible();
  expect((await page.locator('main').innerText()).replace(/\s+/g, ' ')).not.toContain('2029년 2월');
});

// AN-4: 홈 맨 아래 바로가기 줄(전공필수 · 바꾸면 · 비교과의 답 한 줄)을 지웠다. 두 가지는 홈에서 바로, 세 가지는 위 메뉴 한 번이나 탭까지 두 번에 답한다
for (const who of ['song', 'kim'] as const) {
  test(`자주 묻는 다섯 가지: 홈에서 0번, 나머지는 두 번 안 — #${who}`, async ({ page }) => {
    await page.goto(`/#${who}`);
    await ready(page);
    for (const id of ['when', 'next']) await expect(page.locator(`[data-answer="${id}"]`).first(), id).toBeVisible();
    await expect(page.locator('[data-shortcut]')).toHaveCount(0);
    // 다음 학기 과목 → "전체 보기" 한 번이면 남은 학기 전체
    const next = page.locator('[data-answer="next"]');
    const before = await next.locator('section').count();
    const all = page.locator('[data-home-card="next"]').getByRole('button', { name: '전체 보기' }).first();
    if (await all.isVisible()) {
      await all.click();
      await expect.poll(() => next.locator('section').count()).toBeGreaterThan(before);
    }
    await noHorizontalScroll(page);
    // 전공필수 뭐 남았어요? 1번
    await openTop(page, '졸업요건');
    await expect(page.locator('main')).toContainText(/전공필수/);
    // 비교과 몇 점 남았어요? 1번
    await openTop(page, '비교과');
    await expect(page.locator('main')).toContainText(/800점을 다 채웠어요|남은 비교과/);
    // 트랙 바꾸면 어떻게 돼요? 2번
    await openTop(page, '로드맵');
    await openTab(page, '트랙 바꾸면?');
    await expect(page.locator('[data-impact="graduation"]')).toContainText(/\d{4}년 \d{1,2}월/);
  });
}

test('통합 검색: 다섯 질문을 문장 그대로 치면 답 카드가 맨 위', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  for (const q of QUESTIONS) {
    const dialog = await openSearch(page);
    const input = dialog.getByRole('combobox', { name: '통합 검색' });
    await input.fill(q);
    const card = dialog.locator(`[data-search-answer="${ANSWER_ID[q]}"]`);
    await expect(card, q).toBeVisible();
    // 맨 위: 답 카드가 결과 목록보다 앞
    const first = dialog.locator('[data-search-answer], [role="listbox"]').first();
    await expect(first).toHaveAttribute('data-search-answer', ANSWER_ID[q]);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
  // 답 카드의 "자세히 보기"는 근거 화면으로
  const dialog = await openSearch(page);
  await dialog.getByRole('combobox', { name: '통합 검색' }).fill('비교과 몇 점 남았어요?');
  await dialog.getByRole('button', { name: '자세히 보기' }).click();
  await expect(page).toHaveURL(/\/activities$/);
});
