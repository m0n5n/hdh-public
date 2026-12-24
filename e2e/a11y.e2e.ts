// 접근성(M-6): 주요 화면을 axe-core(WCAG 2.1 A·AA)로 검사한다. 위반 0이 목표. 화면마다 가로 스크롤도 본다.
import { test, expect } from '@playwright/test';
import { axe, noHorizontalScroll, prepare, ready } from './helpers';

const SCREENS = ['/#kim', '/#kim/roadmap', '/#song/change', '/#kim/explore', '/how-to-use', '/about', '/#kim/status', '/#kim/activities', '/#kim/help', '/#kim/settings', '/#kim/my-data', '/#kim/privacy', '/#kim/sources', '/#kim/calendar', '/#kim/consult-card', '/input', '/login', '/#song', '/#song/status', '/#park/roadmap', '/#kim/glossary', '/#kim/questions', '/#kim/career'];

test.beforeEach(async ({ page }) => prepare(page));

// AN-4: 내린 화면(비교함 · 공지 · 업데이트 노트 · 학기 돌아보기 · 질문 3개)은 주소가 옮겨 가서 뺐고, 바뀐 화면(트랙 바꾸면? · 트랙 조합 · 사용법 · 소개)을 넣었다
for (const path of SCREENS) {
  test(`axe ${path}`, async ({ page }) => {
    await page.goto(path);
    await ready(page);
    // 바로가기(#학생/화면)는 화면 주소로 옮겨 간 뒤에 본다(옮기는 순간에는 제목이 비어 있다)
    await page.waitForFunction(() => location.hash === '' && document.title !== '');
    await page.waitForTimeout(400);
    await noHorizontalScroll(page);
    const violations = await axe(page);
    const text = violations.map((v) => `${v.id}(${v.impact}): ${v.help} → ${v.nodes.slice(0, 12).map((n) => n.target.join(' ')).join(' | ')}`).join('\n');
    expect(violations, text).toEqual([]);
  });
}
