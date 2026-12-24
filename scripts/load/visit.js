// 부하 시험(k6). 방법과 결과는 docs/measure/load-test.md.
//   rate  : 초당 130건을 1분 동안(기획서 9.3의 기준: 재학생 7,600명이 한 시간에 모두 접속, 순간 10배)
//   rush  : 처음 방문한 1,400명이 PERIOD초에 나눠 들어와 첫 화면에 필요한 파일을 모두 받음(기본 60초)
// 배포된 사이트에는 돌리지 않는다. 로컬에 띄운 서버만 받는다(LOCAL).
import http from 'k6/http';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://localhost:3000';
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
if (!LOCAL.test(BASE)) throw new Error(`로컬 주소만 시험해요: ${BASE}`);

const VISITORS = Number(__ENV.VISITORS || 1400);
const PERIOD = Number(__ENV.PERIOD || 60);
const PAGES = ['/', '/login', '/status', '/roadmap', '/timetable', '/todo'];
const HEADERS = { 'Accept-Encoding': 'gzip, br' };

const scenarios = {
  rate: { executor: 'constant-arrival-rate', exec: 'request', rate: 130, timeUnit: '1s', duration: '60s', preAllocatedVUs: 50, maxVUs: 400 },
  rush: { executor: 'constant-arrival-rate', exec: 'visit', rate: VISITORS, timeUnit: `${PERIOD}s`, duration: `${PERIOD}s`, preAllocatedVUs: 200, maxVUs: VISITORS },
};
const which = __ENV.SCENARIO || 'rate';

export const options = {
  scenarios: { [which]: scenarios[which] },
  discardResponseBodies: true,
  // 기획서 표 24: 95%가 1초 이내, 오류 1% 미만
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<1000'], dropped_iterations: ['count<1'] },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
};

const firstScreen = new Trend('first_screen_all_files', true);

/** 화면마다 서버 HTML이 바로 부르는 파일(스크립트·스타일·글꼴) */
export function setup() {
  const assets = {};
  for (const p of PAGES) {
    const res = http.get(BASE + p, { responseType: 'text' });
    if (res.status !== 200) throw new Error(`${p} ${res.status}`);
    assets[p] = [...new Set([...res.body.matchAll(/(?:src|href)="(\/(?:_next\/static|fonts)\/[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&')))];
  }
  console.log(`첫 화면 파일 ${assets['/'].length + 1}개, 시험할 주소 ${PAGES.length + new Set(Object.values(assets).flat()).size}개`);
  return { assets };
}

export function request({ assets }) {
  const page = PAGES[Math.floor(Math.random() * PAGES.length)];
  // 방문 한 번에 HTML 하나와 파일 여러 개를 받는 비율에 맞춰 섞는다
  const files = assets[page];
  const i = Math.floor(Math.random() * (files.length + 1));
  const res = http.get(BASE + (i === files.length ? page : files[i]), { headers: HEADERS });
  check(res, { '200 응답': (r) => r.status === 200 });
}

export function visit({ assets }) {
  const start = Date.now();
  const html = http.get(`${BASE}/`, { headers: HEADERS });
  const rest = http.batch(assets['/'].map((u) => ['GET', BASE + u, null, { headers: HEADERS }]));
  firstScreen.add(Date.now() - start);
  check([html, ...rest], { '첫 화면 파일을 모두 받음': (all) => all.every((r) => r.status === 200) });
}
