// 브라우저 번역(크롬 등)을 켜고 써도 화면이 멈추지 않고 숫자가 제대로 바뀌는지 본다(src/features/app/translateGuard.ts).
// 진짜 번역은 부르지 않는다. 번역이 하는 일(글자를 떼어 내고 <font>로 바꿔 끼우기)만 흉내 내고 글은 같게 두어, 번역을 안 켠 화면과 그대로 견준다.
import { test, expect, type Page } from '@playwright/test';
import { prepare, ready } from './helpers';

type Way = 'replace' | 'insert' | 'sentence';

/** replace: 글자마다 바로 바꿔 끼움 · insert: <font>를 넣고 나서 글자를 뺌 · sentence: 이웃한 글자를 한 문장으로 묶어 <font> 하나로 */
async function translate(page: Page, way: Way) {
  await page.evaluate((how) => {
    const skip = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'TITLE', 'FONT']);
    // 페이지가 고친 함수가 아니라 브라우저 것을 쓴다(번역은 페이지와 따로 돈다)
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const own = (frame.contentWindow as unknown as { Node: typeof Node }).Node.prototype;
    const { insertBefore, removeChild, replaceChild } = own;
    const wrap = (text: string) => {
      const outer = document.createElement('font');
      const inner = document.createElement('font');
      inner.textContent = text;
      outer.append(inner);
      return outer;
    };
    const one = (n: Node) => {
      const p = n.parentNode as Element | null;
      if (!p || !n.nodeValue?.trim() || skip.has(p.nodeName) || p.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
      if (how === 'replace') return void replaceChild.call(p, wrap(n.nodeValue), n);
      const texts = [n];
      if (how === 'sentence') while (texts.at(-1)!.nextSibling?.nodeType === Node.TEXT_NODE) texts.push(texts.at(-1)!.nextSibling!);
      insertBefore.call(p, wrap(texts.map((t) => t.nodeValue).join('')), n);
      texts.forEach((t) => removeChild.call(p, t));
    };
    const all = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) return one(root);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const found: Node[] = [];
      while (walker.nextNode()) found.push(walker.currentNode);
      found.forEach((n) => n.isConnected && one(n));
    };
    all(document.body);
    new MutationObserver((records) => {
      const changed = records.flatMap((r) => (r.type === 'characterData' ? [r.target] : [...r.addedNodes]));
      setTimeout(() => changed.forEach((n) => n.isConnected && all(n)), 20);
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  }, way);
  await expect(page.locator('main font').first()).toBeAttached();
}

const words = (page: Page) => page.locator('main').first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ''));
const press = (page: Page, name: RegExp) => page.locator('main button').filter({ hasText: name }).first().click();

const CASES: { name: string; path: string; steps: RegExp[] }[] = [
  { name: '졸업요건을 로드맵대로 다시 세기', path: '/#kim/status', steps: [/^\s*로드맵대로/, /^\s*직전 학기/, /^\s*로드맵대로/] },
  { name: '트랙 바꾸면? 부전공에서 마이크로디그리로', path: '/#kim/change', steps: [/^\s*부전공 더하기/, /^\s*MD 더하기/] },
  { name: '시간표 채웠다가 되돌리기', path: '/#kim/timetable', steps: [/^\s*(추천 시간표로 채우기|이대로 쓰기)/, /^\s*채우기 전으로/] },
];

for (const c of CASES) {
  for (const way of ['replace', 'insert', 'sentence'] as const) {
    test(`번역을 켜도 같은 화면: ${c.name} (${way})`, async ({ page, browser }, info) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const plain = await (await browser.newContext(info.project.use)).newPage();
      for (const p of [plain, page]) {
        await prepare(p);
        await p.goto(c.path);
        await ready(p);
        await expect(p.locator('main button').filter({ hasText: c.steps[0] }).first()).toBeVisible();
      }
      await translate(page, way);
      for (const step of c.steps) {
        await press(plain, step);
        await press(page, step);
        await expect.poll(async () => (await words(page)) === (await words(plain)), { message: `${step} 뒤 글자가 번역을 안 켠 화면과 같아야 해요`, timeout: 6_000 }).toBe(true);
      }
      await expect(page.getByText('화면을 그리지 못했어요')).toHaveCount(0);
      expect(errors).toEqual([]);
      await plain.context().close();
    });
  }
}
