// docs/submission의 매뉴얼과 사용 자료 문서(HTML)를 PDF로 만든다: node scripts/submission/build-pdf.mjs
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from '@playwright/test';

const DIR = 'docs/submission';
const TYPE = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const browser = await chromium.launch();
const page = await browser.newPage();
// 서버 없이 파일을 바로 준다(글꼴은 앱의 글꼴 표 그대로)
await page.route('http://doc.local/**', (route) => {
  const p = decodeURIComponent(new URL(route.request().url()).pathname);
  const file = p === '/fonts.css' ? 'src/styles/fonts.css' : p.startsWith('/fonts/') ? join('public', p) : join(DIR, p);
  return existsSync(file) ? route.fulfill({ contentType: TYPE[extname(file)], body: readFileSync(file) }) : route.fulfill({ status: 404 });
});
for (const [html, pdf] of [['manual.html', 'HDH_매뉴얼.pdf'], ['sources.html', 'HDH_사용자료.pdf']]) {
  await page.goto(`http://doc.local/${html}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: join(DIR, pdf), preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<i></i>', footerTemplate: '<div style="width:100%;text-align:center;font-size:8px;color:#5b677d"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
  console.log(pdf);
}
await browser.close();
