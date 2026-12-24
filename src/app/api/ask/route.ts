// 물어보기의 서버 길. 하는 일: 질문과 문단 번호를 받아, 학교 원문 문단을 AI가 두세 문장으로 줄이게 하고, 원문과 글자로 맞춘 뒤 돌려준다.
// 문단 글은 화면이 보내는 것을 믿지 않고 서버가 색인에서 꺼낸다(이 길로 아무 글이나 AI에 보낼 수 없게).
// 질문 · 답 · 접속 주소를 저장하거나 기록에 남기지 않는다. 실패하면 까닭 한 낱말만 돌려주고, 화면은 학교 원문을 그대로 보인다.
import catalog from '@/data/curriculum/catalog.json';
import rawIndex from '@/data/qa/qa-index.json';
import { careOf, findAnswer, kindOf, MAX_QUESTION, maskPersonal } from '@/lib/ask';
import { checkAnswer } from '@/lib/ask/guard';
import { allow, type Hits } from '@/lib/ask/limit';
import { llmConfig, newSpend, summarize } from '@/lib/ask/llm';
import { buildQaIndex, type QaIndex, type QaIndexRaw } from '@/lib/qa';

const spend = newSpend();
const hits: Hits = new Map();
let index: QaIndex | null = null;
let courses: string[] | null = null;

const courseNames = () => (courses ??= (catalog as { courses: { name: string }[] }).courses.map((c) => c.name));
const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const none = (reason: string, status = 200) => reply({ ok: false, reason }, status);

/** 같은 출처에서 온 요청만 */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (!origin || (site && site !== 'same-origin')) return false;
  try {
    return new URL(origin).host === (request.headers.get('x-forwarded-host') ?? request.headers.get('host'));
  } catch {
    return false;
  }
}

const MAX_BYTES = 4000;
/** 몸을 읽다가 너무 크면 끊는다(null) */
async function readSmall(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let text = '';
  for (let size = 0; ; ) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return none('origin', 403);
  const text = await readSmall(request);
  if (text === null) return none('long', 413);
  let body: { question?: unknown; passages?: unknown };
  try {
    body = JSON.parse(text) ?? {};
  } catch {
    return none('shape', 400);
  }
  const { question, passages } = body;
  if (typeof question !== 'string' || !question.trim() || question.length > MAX_QUESTION) return none('question', 400);
  if (!Array.isArray(passages) || passages.length < 1 || passages.length > 3 || !passages.every((p) => Number.isInteger(p))) return none('passages', 400);

  const config = llmConfig(process.env);
  if (!config) return none('off');
  // 몸이 멀쩡하고 AI가 켜져 있을 때만 센다(깨진 요청으로 다른 사람의 몫을 다 쓰지 못하게)
  const now = Date.now();
  const key = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (!allow(hits, key, now)) return none('busy', 429);
  // 학사 규정 질문이고, 서버가 다시 찾아도 그 문단이 나올 때만 AI를 부른다
  if (kindOf(question).kind !== 'rule' || careOf(question)) return none('kind');
  index ??= buildQaIndex(rawIndex as unknown as QaIndexRaw);
  const found = findAnswer(index, question, null, 12);
  const known = new Set(found.hits.map((h) => h.index));
  const ids = (passages as number[]).filter((p) => known.has(p));
  if (!found.found || ids.length === 0) return none('passages');
  const source = ids.map((i) => {
    const p = index!.raw.paragraphs[i];
    return `${p.path.join(' > ')}\n${p.text}`.slice(0, 2600);
  });

  const out = await summarize(config, maskPersonal(question), source, spend, now, fetch);
  if ('miss' in out) return none(out.miss);
  const checked = checkAnswer(out.text, source, courseNames());
  // AI가 "문단에 답이 없다"고 하면(빈 답) 화면은 찾지 못한 것으로 낮춘다. 그 밖의 어긋남은 원문을 그대로 보인다
  if (!checked.ok) return none(checked.reason === 'empty' ? 'noanswer' : 'check');
  return reply({ ok: true, lines: checked.answer.lines, cites: checked.answer.cites.map((c) => ids[c - 1]) });
}
