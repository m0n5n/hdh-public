// 로드맵 진단 "이 로드맵, 잘 짰을까요?"(RM-2): 맨 위 한 문장 요약과 항목 카드, 카드를 누르면 지도에서 그 학기가 강조되고 "고치기"가 동작을 실행한다(되돌리기 가능).
// 목표에서 거꾸로 채우기(놓아 본 안 → 받아들이기 → 되돌리기), 졸업 후 5년 초안(선배 로드맵·자격증에서, 없으면 빈칸 채우기 틀), 선배 로드맵 가져오기·공개의 진단 요약.
import { test, expect, type Page } from '@playwright/test';
import { noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

async function openRoadmap(page: Page, id: string) {
  await page.goto(`/#${id}/roadmap`);
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-roadmap-review]')).toBeVisible();
}

for (const id of ['lee', 'park', 'kim', 'han', 'choi', 'song', 'oh', 'lim']) {
  test(`#${id}: 진단 요약 한 문장과 항목 카드(점수·등급 없음)`, async ({ page }) => {
    await openRoadmap(page, id);
    const review = page.locator('[data-roadmap-review]');
    await expect(review.getByRole('heading', { name: '이 로드맵, 잘 짰을까요?' })).toBeVisible();
    await expect(review.locator('[data-review-summary]')).toHaveText(/^\d개 (모두 좋아요|중 .*(좋아요|살펴봐요|고쳐야 해요))$/);
    const items = review.locator('[data-review-item]');
    expect(await items.count()).toBeGreaterThanOrEqual(5);
    await expect(review).not.toContainText(/\d+점 만점|등급|%/);
    // 졸업 항목이 좋아요인 것과 목표 머리의 결론이 "지금 계획이면"인 것이 같다(결론과 진단이 다른 말을 하지 않는다)
    const good = (await review.locator('[data-review-item="graduation"]').getAttribute('data-review-status')) === 'good';
    const conclusion = await page.locator('[data-roadmap-conclusion]').innerText();
    expect(conclusion.includes('지금 계획이면')).toBe(good);
    await noHorizontalScroll(page);
  });
}

// AM-1: 진단 항목이 7개에서 9개로 늘었다(이수 학년 · 고르지 않은 과목). 같은 두 문장을 새 항목 수로 본다
test('송바름: "9개 중 6개는 좋아요 · 2개는 살펴봐요 · 1개는 고쳐야 해요". 카드를 누르면 지도에서 강조, 고치기는 넣고 되돌릴 수 있다', async ({ page }) => {
  await openRoadmap(page, 'song');
  const review = page.locator('[data-roadmap-review]');
  // AC-1: 처음은 지금 트랙 기준(홈과 같은 답)이라 고칠 것이 없다. 바꿀 트랙 기준을 고르면 그 기준의 진단이 나온다
  await expect(review.locator('[data-review-summary]')).toHaveText('9개 중 8개는 좋아요 · 1개는 살펴봐요');
  await page.locator('[data-auto-proposal]').getByRole('button', { name: '배치 보기' }).click();
  await page.getByRole('switch', { name: '융합보안학과로 바꾸면' }).click();
  await page.locator('[data-auto-proposal]').getByRole('button', { name: '자동 배치 접기' }).click();
  await expect(review.locator('[data-review-summary]')).toHaveText('9개 중 6개는 좋아요 · 2개는 살펴봐요 · 1개는 고쳐야 해요');
  // 졸업요건의 까닭은 목표 머리의 결론과 같은 말
  await expect(review.locator('[data-review-item="graduation"]')).toContainText('융합보안학과 전공필수 15학점 부족');
  await expect(page.locator('[data-roadmap-conclusion]')).toContainText('융합보안학과 전공필수 15학점 부족');
  // 놓치면 밀리는 과목 카드를 누르면 지도에서 그 학기가 강조된다
  const critical = review.locator('[data-review-item="critical"]');
  await critical.getByRole('button').first().click();
  await expect(critical.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-roadmap-map] [data-marked]').first()).toBeAttached();
  // 고치기: 과목을 넣는다 → 카드 글이 바뀐다 → 되돌리면 돌아온다
  const before = (await critical.innerText()).trim();
  await review.locator('[data-review-act="critical"]').click();
  await expect(page.getByText(/에 넣었어요$/)).toBeVisible();
  await expect(critical).not.toHaveText(before);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(critical).toContainText('암호학의 기초');
  // 졸업요건 고치기: 자동 배치 제안이 펼쳐진다
  await review.locator('[data-review-act="graduation"]').click();
  await expect(page.locator('[data-auto-plan="roadmap"]').getByRole('button', { name: '이 계획을 내 로드맵으로' })).toBeVisible();
});

test('목표에서 거꾸로 채우기: 놓아 본 안(졸업 시기 먼저) → 받아들이기 → 목표 준비가 늘고, 되돌리기로 돌아온다', async ({ page }) => {
  // AK-2: 이번 학기(2026-2) 과목은 수강 중이라 놓을 자리는 2027-1부터다. 김상상의 남은 목표 준비(자격증)는 2027년 회차가 아직 공고 전이라
  // 놓을 것이 없어, 놓을 것이 있는 한다온으로 본다
  await openRoadmap(page, 'han');
  // 목표 준비 가운데 로드맵에 없는 수는 진단의 목표 연결 카드가 말한다(결론 한 문장은 "했어요" 수만 센다)
  const goalCard = page.locator('[data-review-item="goal"]');
  const before = (await goalCard.innerText()).match(/로드맵에 없는 목표 준비 \d+개/)![0];
  // D-044: 같은 일을 하던 목표 머리의 "목표에 맞추기"는 뺐다. 진단의 목표 연결 카드에서 연다
  await page.locator('[data-review-act="goal"]').click();
  const sheet = page.getByRole('dialog', { name: '로드맵의 목표' });
  await expect(sheet.getByRole('heading', { name: '목표에 맞춰 놓아 본 안' })).toBeVisible();
  await expect(sheet.locator('[data-goal-fit-verdict]')).toHaveText(/졸업 시기는 그대로예요|먼저 알려요: 이대로 넣으면 졸업이 .* 늦어져/);
  await sheet.getByRole('button', { name: '받아들이기' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText(/^목표에 맞춰 \d+개를 로드맵에 넣었어요$/)).toBeVisible();
  await expect(goalCard).not.toContainText(before);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(goalCard).toContainText(before);
});

test('졸업 후 5년 초안: 목표와 이어지는 선배 로드맵에서 온 줄을 받아 쓰면 지도에 보이고, 목표가 없으면 빈칸 채우기 틀만', async ({ page }) => {
  await openRoadmap(page, 'kim');
  const mini = page.locator('[data-roadmap-map]').getByRole('navigation', { name: '전체 지도' });
  const go = async () => {
    if ((await mini.count()) > 0) await mini.getByRole('button', { name: '목표' }).click();
    // AK-2: 지도에는 적은 해와 첫 빈 해 하나만 있다. 아무 칸이나 누르면 같은 시트
    const cell = page.locator('[data-map-after]').first();
    await cell.scrollIntoViewIfNeeded();
    await cell.click();
  };
  await go();
  const sheet = page.getByRole('dialog', { name: '졸업 후 5년' });
  const draft = sheet.locator('[data-after-draft]');
  await expect(draft.getByText('졸업 동문 로드맵에서').first()).toBeVisible();
  const line = draft.locator('li').filter({ hasText: '2년 차' });
  await expect(line).toContainText('금융 데이터 분석 자격 취득');
  await line.getByRole('button', { name: '이 줄 쓰기' }).click();
  await expect(sheet.getByRole('textbox', { name: '2년 차' })).toHaveValue(/금융 데이터 분석 자격 취득/);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-map-after="2"]').first()).toContainText('금융 데이터 분석 자격 취득');
  // 목표가 없는 학생: 틀만
  await openRoadmap(page, 'oh');
  await go();
  await expect(page.getByRole('dialog', { name: '졸업 후 5년' }).locator('[data-after-template] li')).toHaveCount(5);
});

test('선배 로드맵 가져오기·공개: 같은 진단 요약이 보인다', async ({ page }) => {
  await page.goto('/#kim/shared');
  await ready(page);
  await expect(page.locator('[data-review-publish]')).toContainText(/내 대표 로드맵 진단 · \d개 (모두 좋아요|중 )/);
  await expect(page.locator('[data-review-adopt]')).toContainText('내 기준으로 가져오면');
  await expect(page.locator('[data-review-adopt]')).toContainText(/\d개 (모두 좋아요|중 )|진단하지 못했어요/);
  await noHorizontalScroll(page);
});
