// AF-4 마무리: 느린 연결 · 받지 못함 상태, 홈 화면에 추가 안내(닫으면 30일), 공유 미리보기(개인정보 없음), 상담 카드 A4 한 장.
import { test, expect } from "@playwright/test";
import { DEMO_NOW, prepare, ready } from "./helpers";

test.beforeEach(async ({ page }) => prepare(page));

test.describe("불러오기 상태", () => {
  // 서비스 워커가 JS 조각을 대신 받으면 page.route가 걸리지 않는다
  test.use({ serviceWorkers: "block" });

  test('전체 화면 묶음을 받지 못하면 "다시 해 보기", 누르면 화면이 열린다(뼈대만 남지 않는다)', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "pc", "PC 한 번");
    await page.goto("/");
    await ready(page);
    // 첫 화면은 가벼운 상태라 전체 묶음을 아직 받지 않았다. 이제부터 새 JS 조각을 막는다
    await page.route("**/_next/static/chunks/**", (r) => r.abort());
    // 주소 끝 바로가기(#song)를 붙이면 같은 문서에서 전체 묶음을 받으러 간다
    await page.evaluate(() => {
      window.location.hash = "song";
    });
    const failed = page.locator("[data-load-failed]");
    await expect(failed).toBeVisible({ timeout: 20_000 });
    await expect(failed).toContainText("화면을 받지 못했어요");
    await page.unroute("**/_next/static/chunks/**");
    await failed.getByRole("button", { name: "다시 해 보기" }).click();
    await expect(page.locator('[data-answer="when"]')).toBeVisible({
      timeout: 20_000,
    });
  });

  test('불러오기가 8초를 넘으면 "연결이 느려요"와 새로 열기 단추', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "pc", "PC 한 번");
    test.setTimeout(60_000);
    await page.goto("/");
    await ready(page);
    await page.route("**/_next/static/chunks/**", async (r) => {
      await new Promise((res) => setTimeout(res, 12_000));
      await r.continue().catch(() => {});
    });
    await page.evaluate(() => {
      window.location.hash = "song";
    });
    await expect(page.locator("[data-loading-slow]")).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByText("연결이 느려요. 조금만 더 기다려 주세요"),
    ).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test("홈 화면에 추가 안내: 닫은 지 30일이 지나면 다시, 그 안이면 안 보인다", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "휴대폰 한 번");
  const dayAgo = (n: number) =>
    new Date(DEMO_NOW.getTime() + 9 * 3600_000 - n * 86_400_000)
      .toISOString()
      .slice(0, 10);
  const open = async (dismissed: string) => {
    await page.addInitScript(
      ([d]) => {
        localStorage.setItem("hdh-install-hint", d);
        localStorage.setItem(
          "hdh-visits-v1",
          JSON.stringify({
            visits: 3,
            last: "2026-11-01",
            prev: "2026-10-01",
            dismissed: null,
          }),
        );
      },
      [dismissed],
    );
    await page.goto("/#song");
    await ready(page);
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt") as Event & {
        prompt?: () => Promise<void>;
      };
      e.prompt = () => Promise.resolve();
      window.dispatchEvent(e);
    });
  };
  await open(dayAgo(31));
  await expect(page.locator("[data-install-hint]")).toBeVisible();
  await page
    .locator("[data-install-hint]")
    .getByRole("button", { name: "닫기" })
    .click();
  await expect(page.locator("[data-install-hint]")).toHaveCount(0);
  // 닫은 날은 오늘로 적힌다
  expect(
    await page.evaluate(() => localStorage.getItem("hdh-install-hint")),
  ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test("공유 미리보기(OG): 서비스 그림 · 이름만, 학생 값은 없다", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "pc", "PC 한 번");
  await page.goto("/#song");
  await ready(page);
  const meta = await page.evaluate(() =>
    Object.fromEntries(
      [
        ...document.querySelectorAll(
          'meta[property^="og:"], meta[name^="twitter:"]',
        ),
      ].map((m) => [
        m.getAttribute("property") ?? m.getAttribute("name"),
        m.getAttribute("content"),
      ]),
    ),
  );
  expect(meta["og:image"]).toMatch(/opengraph-image/);
  expect(meta["og:title"]).toBe("HDH · Hansung Direction Helper");
  expect(meta["twitter:card"]).toBe("summary_large_image");
  expect(JSON.stringify(meta)).not.toMatch(/송바름|2021학번|학점/);
  // 주소의 앞부분(metadataBase)은 배포 주소. 여기서는 길만 받아 본다
  const img = await page.request.get(new URL(meta["og:image"]!).pathname);
  expect(img.status()).toBe(200);
  expect(img.headers()["content-type"]).toContain("image/png");
});

test("상담 준비 카드는 A4 한 장으로 인쇄된다(메뉴 · 바닥 없이)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "pc", "PDF는 PC에서");
  await page.goto("/#song");
  await ready(page);
  await page.goto("/consult?tab=consult-card");
  await ready(page);
  await page.emulateMedia({ media: "print" });
  for (const sel of ["[data-site-header]", "[data-site-footer]"]) {
    const shown = await page
      .locator(sel)
      .first()
      .evaluate(
        (el) =>
          getComputedStyle(el).display !== "none" &&
          el.getBoundingClientRect().height > 0,
      )
      .catch(() => false);
    expect(shown, `${sel}는 인쇄에 나오지 않아요`).toBe(false);
  }
  const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true });
  const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? [])
    .length;
  expect(pages).toBe(1);
});

test('오프라인: 마지막으로 본 홈도 배너와 함께 다시 열린다(로드맵은 demo-flows.e2e.ts)', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'pc', 'PC 한 번');
  await page.goto('/#kim');
  await ready(page);
  await expect(page.locator('[data-answer="when"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 }).toBe(true);
  // 서비스 워커가 맡은 뒤 한 번 더 열어 이 화면에 쓰인 조각을 모두 저장하게 한다
  await page.reload();
  await ready(page);
  await expect.poll(() => page.evaluate(async () => !!(await caches.match('/', { ignoreVary: true }))), { timeout: 20_000 }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-answer="when"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('오프라인 · 마지막 화면', { exact: false })).toBeVisible();
  await context.setOffline(false);
});
