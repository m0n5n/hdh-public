// 진로 로드맵 활용(RM-3): 학기 중 점검(지금 여기 학기 상세 맨 위)과 지난 학기의 "계획과 기록" 한 줄, 내보내기(포트폴리오의 로드맵 한 장),
// 선배·추천 로드맵과 나란히 보기(칸 단위 "이것만 가져오기"), 홈의 로드맵 요약, 상담 카드의 로드맵(길 모양).
import { test, expect } from '@playwright/test';
import { noHorizontalScroll, prepare, ready, showTerm } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

test('학기 중 점검: 지금 학기 상세 맨 위에 한 것·하는 중·아직과 달성률, 지난 학기를 누르면 계획과 기록 한 줄', async ({ page }) => {
  await page.goto('/#kim/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  // AM-2: 학기 상세는 그 학기 칸의 ⋯ 시트
  await showTerm(page, 6);
  await page.locator('[data-term-menu="6"]').click();
  const check = page.locator('[data-term-check]');
  await expect(check.getByRole('heading', { name: '이번 학기 점검' })).toBeVisible();
  // AC-1: 학기 중에는 문장·달성률 대신 상태 개수(하는 중 n)
  await expect(check.locator('[data-term-check-group="doing"]')).toContainText(/하는 중\s*\d+/);
  await expect(check.locator('[data-term-check-group]')).toHaveCount(3);
  // 지난 학기(3학년 1학기): 계획했지만 못 들은 과목이 한 줄로 남는다
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await showTerm(page, 5);
  await page.locator('[data-term-menu="5"]').click();
  await expect(page.locator('[data-term-record]')).toContainText('못 들은 과목: 머신러닝 활용 경제분석');
  await expect(page.locator('[data-term-check]')).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('내보내기: 로드맵에서 누르면 포트폴리오의 "진로 로드맵 한 장"이 열리고, 목표·결론·지도·진단이 로드맵 화면과 같다', async ({ page }) => {
  await page.goto('/#song/roadmap');
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  const conclusion = (await page.locator('[data-roadmap-conclusion]').innerText()).replace(/\s+/g, ' ').trim();
  const goal = (await page.locator('[data-goal-open]').innerText()).trim();
  // AL-2: 내보내기 안에 이미지 · 주소 · 포트폴리오 PDF 셋(AM-2부터 ⋯ 안)
  await page.getByRole('button', { name: '더보기', exact: true }).click();
  await page.locator('[data-menu="export"]').click();
  await expect(page.locator('[data-export]')).toHaveCount(3);
  await page.locator('[data-export="pdf"]').click();
  await expect(page).toHaveURL(/\/portfolio$/);
  const sheet = page.locator('[data-one-page]');
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText(`목표: ${goal}`);
  expect(goal).toBe('금융 이상거래탐지(FDS) 분석가');
  await expect(sheet).toContainText(conclusion);
  // 같은 진단(review.ts): 로드맵에서 고쳐야 할 진단이 없었으니 한 장에도 "고쳐야 해요"가 없다
  await expect(sheet.locator('[data-one-page-review]')).toContainText('9개 중 8개는 좋아요 · 1개는 살펴봐요');
  await expect(sheet.locator('[data-map-strip]')).toBeVisible();
  await expect(sheet).toContainText('참고용 · 최종 확인은 학사 안내에서');
  // 이름은 학생이 적을 때만 한 장에 들어간다
  await expect(sheet).not.toContainText('송바름');
  await page.getByRole('textbox', { name: /^이름/ }).fill('홍길동');
  await expect(sheet).toContainText('홍길동');
  await expect(page.getByRole('button', { name: '그림으로 저장' })).toBeVisible();
  await noHorizontalScroll(page);
});

test('선배·추천 로드맵과 나란히: 다른 칸이 표시되고, 칸의 "이것만 가져오기"로 내 로드맵에 넣는다(되돌리기 가능)', async ({ page }) => {
  await page.goto('/#kim/shared');
  await ready(page);
  const side = page.locator('[data-side-by-side]');
  await expect(side.locator('[data-map-strip]')).toHaveCount(2);
  await expect(side).toContainText(/다른 칸 \d+곳|다른 칸이 없어요/);
  const take = side.getByRole('button', { name: /칸만 가져오기$/ });
  if ((await take.count()) > 0) {
    await take.first().scrollIntoViewIfNeeded();
    await take.first().click();
    await expect(page.getByText(/내 로드맵에 넣었어요$|새로 가져올 것이 없어요$/)).toBeVisible();
  }
  await noHorizontalScroll(page);
});

test('홈의 로드맵 요약: 목표와 진단 한 줄, 누르면 진로 로드맵', async ({ page }) => {
  await page.goto('/#song');
  await ready(page);
  const brief = page.locator('[data-roadmap-brief]');
  await expect(brief).toContainText('목표 · 금융 이상거래탐지(FDS) 분석가');
  // AC-1: 목표 준비는 로드맵 머리와 같은 세 숫자 한 줄
  await expect(brief).toContainText('목표 준비 13개 · 마침 0 · 로드맵에 있음 8 · 없음 5');
  await brief.click();
  await expect(page).toHaveURL(/\/roadmap$/);
  await expect(page.locator('[data-roadmap-board]')).toBeVisible();
});

test('상담 준비 카드의 로드맵은 길 모양(남은 학기 → 졸업)', async ({ page }) => {
  await page.goto('/#kim/consult-card');
  await ready(page);
  const path = page.locator('[data-card-path]').first();
  await expect(path).toBeVisible();
  await expect(path.getByRole('listitem').last()).toHaveText('졸업');
});
