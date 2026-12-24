'use client';

// 찾은 원문을 서버에 보내 줄인 글을 받는다. 보내는 것은 질문과 문단 번호뿐이다(성적 · 학번 · 이름 · 트랙은 보내지 않는다).
// 열쇠가 없거나 늦거나 검사에서 떨어지면 원문 답을 그대로 돌려준다.
import { maskPersonal } from '@/lib/ask';
import { withSummary, type AskAnswer } from './viewModel';

const WAIT_MS = 3500;
/** 서버에 열쇠가 없다고 한 번 들으면 이 탭에서는 다시 묻지 않는다 */
let off = false;

export async function summarized(question: string, a: AskAnswer): Promise<AskAnswer> {
  if (a.kind !== 'source' || a.care || off) return a;
  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: maskPersonal(question), passages: a.sources.map((s) => s.index) }),
      signal: AbortSignal.timeout(WAIT_MS),
    });
    const body = (await res.json()) as { reason?: string };
    if (body.reason === 'off') off = true;
    return withSummary(a, body);
  } catch {
    return a;
  }
}
