// T-1 "답이 하나로": 홈 내 졸업 계획 3문장 · 자주 묻는 다섯 가지를 홈에서 0~1번 누름에 · 통합 검색 답 카드 · 질문 3개로 계획 만들기.
// PC·휴대폰 두 크기에서 돈다(playwright.config.ts).
import { test, expect, type Page } from '@playwright/test';
import { noHorizontalScroll, prepare, ready } from './helpers';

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
  await expect(when.getByRole('heading', { level: 1 })).toHaveText('지금 계획이면 2028년 8월이에요');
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
  await expect(page.locator('[data-answer="now"]').getByRole('button', { name: '로드맵 짜기' })).toBeVisible();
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

for (const who of ['song', 'kim'] as const) {
  test(`자주 묻는 다섯 가지: 홈에서 누름 0번(다음 학기 전체는 1번) — #${who}`, async ({ page }) => {
    await page.goto(`/#${who}`);
    await ready(page);
    const taps: Record<string, number> = {};
    for (const q of QUESTIONS) {
      const answer = page.locator(`[data-answer="${ANSWER_ID[q]}"]`).first();
      await expect(answer, q).toBeVisible();
      expect((await answer.innerText()).trim().length, q).toBeGreaterThan(4);
      taps[q] = 0;
    }
    // AC-2: 질문 문구는 홈에서 뺐다. 답은 바로 가기 카드의 한 줄(전공필수 → 졸업요건, 바꾸면 → 로드맵, 비교과 → 비교과)
    for (const [key, id] of [['grad', 'required'], ['roadmap', 'change'], ['activities', 'points']] as const) await expect(page.locator(`[data-shortcut="${key}"] [data-answer="${id}"]`)).toBeVisible();
    // 다음 학기 과목 → "전체 보기" 한 번이면 남은 학기 전체
    const next = page.locator('[data-answer="next"]');
    const before = await next.locator('section').count();
    const all = page.locator('[data-home-card="next"]').getByRole('button', { name: '전체 보기' }).first();
    if (await all.isVisible()) {
      await all.click();
      await expect.poll(() => next.locator('section').count()).toBeGreaterThan(before);
      taps['다음 학기 전체'] = 1;
    }
    test.info().annotations.push({ type: 'taps', description: JSON.stringify(taps) });
    await noHorizontalScroll(page);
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

test('질문 3개로 계획 만들기(/plan/quick): 홈에서 → 미리 고른 답 → 결과 → 이대로 내 로드맵으로 → 되돌리기·다시하기 → 홈도 같은 답', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  await page.getByRole('button', { name: '계획 바꾸기' }).click();
  await expect(page).toHaveURL(/\/plan\/quick$/);
  await ready(page);
  // ① 트랙을 바꿀 건가요? — 바꿀 계획(융합보안학과)이 미리 골라져 있다
  await expect(page.getByRole('heading', { name: '트랙을 바꿀 건가요?' })).toBeVisible();
  await expect(page.getByRole('radio', { name: '바꿀 곳 고르기' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('바꿀 곳')).toHaveValue('dept-convergence-security');
  await noHorizontalScroll(page);
  await page.getByRole('button', { name: '다음', exact: true }).click();
  // ② 언제 졸업하고 싶어요?
  await expect(page.getByRole('heading', { name: '언제 졸업하고 싶어요?' })).toBeVisible();
  await expect(page.getByRole('radio', { name: /가장 빠르게/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: '다음', exact: true }).click();
  // ③ 한 학기에 몇 학점까지? + 계절학기 써도 돼요
  await expect(page.getByRole('heading', { name: '한 학기에 몇 학점까지 들을까요?' })).toBeVisible();
  await expect(page.getByRole('radio', { name: '18학점' })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel('계절학기 써도 돼요').check();
  await page.getByRole('button', { name: '계획 보기' }).click();
  // 결과 한 화면: 결론 + 학기별 과목표 + 버튼 하나 + 조금 바꿀래요
  const result = page.locator('[data-quick-result]');
  await expect(result.getByRole('heading', { level: 2 })).toHaveText('4학년 두 학기에 이렇게 들으면 2028년 2월 졸업');
  await expect(result.getByRole('region', { name: '4학년 1학기(2027-1)' })).toBeVisible();
  await expect(result.getByRole('button', { name: '조금 바꿀래요' })).toBeVisible();
  await noHorizontalScroll(page);
  await result.getByRole('button', { name: '이대로 내 로드맵으로' }).click();
  await expect(page.getByText('내 로드맵으로 옮겼어요(예전 로드맵은 비교함에)')).toBeVisible();
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByRole('button', { name: '다시하기' })).toBeEnabled();
  await page.getByRole('button', { name: '다시하기' }).click();
  await result.getByRole('button', { name: '홈', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-answer="when"]').getByRole('heading', { level: 1 })).toHaveText('2028년 2월에 졸업할 수 있어요');
  await expect(page.locator('[data-plan-summary] [data-basis]')).toHaveText(/^내 로드맵 · .*기준$/);
});

test('로드맵에서도 질문 3개로 계획 만들기로 들어간다', async ({ page }) => {
  await page.goto('/#kim/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  // AM-2: 자동 배치는 머리의 "다시 배치" 시트. 그 안에 질문 3개로 계획 만들기가 있다
  await page.getByRole('button', { name: '다시 배치' }).click();
  await page.getByRole('button', { name: '질문 3개로 계획 만들기' }).first().click();
  await expect(page).toHaveURL(/\/plan\/quick$/);
  await expect(page.getByRole('radio', { name: '지금 그대로' })).toHaveAttribute('aria-checked', 'true');
});
