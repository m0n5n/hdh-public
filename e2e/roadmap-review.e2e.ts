// 로드맵 진단(RM-2 → AM-2 "고칠 점 한 줄"): 가장 급한 것 하나와 단추 하나, 나머지는 "다른 점 n개". 단추가 동작을 실행한다(되돌리기 가능).
// 옛 진단 카드를 기대하던 시험을 같은 진단(review.ts)을 보여 주는 한 줄에서 보도록 고쳤다.
// 목표에서 거꾸로 채우기(놓아 본 안 → 받아들이기 → 되돌리기), 졸업 후 5년 초안(선배 로드맵·자격증에서, 없으면 빈칸 채우기 틀), 선배 로드맵 가져오기·공개의 진단 요약.
import { test, expect, type Page } from '@playwright/test';
import { noHorizontalScroll, prepare, ready } from './helpers';

test.beforeEach(async ({ page }) => prepare(page));

async function openRoadmap(page: Page, id: string) {
  await page.goto(`/#${id}/roadmap`);
  await expect(page).toHaveURL(/\/roadmap$/);
  await ready(page);
  await expect(page.locator('[data-next]')).toBeVisible();
}

/** 고칠 점 전부(첫 줄 + 펼친 줄)의 id */
async function issues(page: Page) {
  const line = page.locator('[data-next]');
  const more = line.locator('[data-next-more]');
  if ((await more.count()) > 0 && (await more.getAttribute('aria-expanded')) === 'false') await more.click();
  const first = await line.getAttribute('data-next');
  return [...(first === 'none' ? [] : [first!]), ...(await line.locator('[data-next-item]').evaluateAll((els) => els.map((e) => e.getAttribute('data-next-item')!)))];
}

for (const id of ['lee', 'park', 'kim', 'han', 'choi', 'song', 'oh', 'lim']) {
  test(`#${id}: 고칠 점은 한 줄과 단추 하나(점수·등급 없음), 나머지는 펼쳐서`, async ({ page }) => {
    await openRoadmap(page, id);
    const line = page.locator('[data-next]');
    await expect(line.locator('[data-next-text]')).toHaveCount(1);
    expect(await line.locator('[data-next-act]').count()).toBeLessThanOrEqual(1);
    const all = await issues(page);
    await expect(line).not.toContainText(/\d+점 만점|등급|%/);
    // 졸업이 고칠 점에 없는 것과 머리의 결론이 "지금 계획이면"인 것이 같다(결론과 진단이 다른 말을 하지 않는다)
    const conclusion = await page.locator('[data-roadmap-conclusion]').innerText();
    expect(conclusion.includes('지금 계획이면')).toBe(!all.includes('graduation'));
    await noHorizontalScroll(page);
  });
}

test('송바름: 바꿀 트랙 기준이면 졸업 · 놓치면 밀리는 과목이 고칠 점에 나오고, 단추는 넣고 되돌릴 수 있다', async ({ page }) => {
  await openRoadmap(page, 'song');
  const line = page.locator('[data-next]');
  // AC-1: 처음은 지금 트랙 기준(홈과 같은 답)이라 고쳐야 할 진단이 없다. 바꿀 트랙 기준을 고르면 그 기준의 진단이 나온다
  expect(await issues(page)).not.toContain('graduation');
  await page.getByRole('button', { name: '다시 배치' }).click();
  await page.getByRole('switch', { name: '융합보안학과로 바꾸면' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-roadmap-conclusion]')).toContainText('융합보안학과 전공필수 15학점 부족');
  const all = await issues(page);
  expect(all).toEqual(expect.arrayContaining(['graduation', 'critical']));
  // 졸업요건의 까닭은 머리의 결론과 같은 말
  await expect(line).toContainText('융합보안학과 전공필수 15학점 부족');
  // 고치기: 놓치면 밀리는 과목을 넣는다 → 글이 바뀐다 → 되돌리면 돌아온다
  const critical = line.locator('[data-next-item="critical"]');
  await expect(critical).toContainText('암호학의 기초');
  const before = (await critical.innerText()).trim();
  await line.locator('[data-next-act="critical"]').click();
  await expect(page.getByText(/에 넣었어요$/)).toBeVisible();
  await expect.poll(async () => ((await critical.count()) > 0 ? (await critical.innerText()).trim() : '')).not.toBe(before);
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(critical).toContainText('암호학의 기초');
  // 졸업요건 고치기: 자동 배치 시트가 열린다
  await line.locator('[data-next-act="graduation"]').click();
  await expect(page.locator('[data-auto-plan="roadmap"]').getByRole('button', { name: '이 계획을 내 로드맵으로' })).toBeVisible();
});

test('목표에서 거꾸로 채우기: 놓아 본 안(졸업 시기 먼저) → 받아들이기 → 목표 준비가 늘고, 되돌리기로 돌아온다', async ({ page }) => {
  // AK-2: 이번 학기(2026-2) 과목은 수강 중이라 놓을 자리는 2027-1부터다. 김상상의 남은 목표 준비(자격증)는 2027년 회차가 아직 공고 전이라
  // 놓을 것이 없어, 놓을 것이 있는 한다온으로 본다
  await openRoadmap(page, 'han');
  // 목표 준비 가운데 로드맵에 없는 수는 진단의 목표 연결 카드가 말한다(결론 한 문장은 "했어요" 수만 센다)
  await issues(page);
  const goalCard = page.locator('[data-next-item="goal"], [data-next="goal"]').first();
  await expect(goalCard).toContainText(/로드맵에 없는 목표 준비 \d+개/);
  const before = (await goalCard.innerText()).match(/로드맵에 없는 목표 준비 \d+개/)![0];
  // D-044: 같은 일을 하던 목표 머리의 "목표에 맞추기"는 뺐다. 진단의 목표 연결 카드에서 연다
  await page.locator('[data-next-act="goal"]').click();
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
  // AM-2: 졸업 후 5년은 로드맵 ⋯의 "한 장 지도 · 졸업 후 5년" 시트
  const go = async () => {
    await page.getByRole('button', { name: '더보기', exact: true }).click();
    await page.locator('[data-menu="after"]').click();
  };
  await go();
  const sheet = page.getByRole('dialog', { name: '한 장 지도 · 졸업 후 5년' });
  const draft = sheet.locator('[data-after-draft]');
  await expect(draft.getByText('졸업 동문 로드맵에서').first()).toBeVisible();
  const line = draft.locator('li').filter({ hasText: '2년 차' });
  await expect(line).toContainText('금융 데이터 분석 자격 취득');
  await line.getByRole('button', { name: '이 줄 쓰기' }).click();
  await expect(sheet.getByRole('textbox', { name: '2년 차' })).toHaveValue(/금융 데이터 분석 자격 취득/);
  await expect(sheet.locator('[data-map-after="2"]').first()).toContainText('금융 데이터 분석 자격 취득');
  // 목표가 없는 학생: 틀만
  await openRoadmap(page, 'oh');
  await go();
  await expect(page.getByRole('dialog', { name: '한 장 지도 · 졸업 후 5년' }).locator('[data-after-template] li')).toHaveCount(5);
});

test('선배 로드맵 가져오기·공개: 같은 진단 요약이 보인다', async ({ page }) => {
  await page.goto('/#kim/shared');
  await ready(page);
  await expect(page.locator('[data-review-publish]')).toContainText(/내 대표 로드맵 진단 · \d개 (모두 좋아요|중 )/);
  await expect(page.locator('[data-review-adopt]')).toContainText('내 기준으로 가져오면');
  await expect(page.locator('[data-review-adopt]')).toContainText(/\d개 (모두 좋아요|중 )|진단하지 못했어요/);
  await noHorizontalScroll(page);
});
