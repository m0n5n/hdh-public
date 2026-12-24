// 이름 뒤에 붙는 조사를 받침에 맞게 고른다. 과목명·전공명처럼 데이터에서 오는 말 뒤에 쓴다.
export function hasFinalConsonant(word: string, forRo = false): boolean {
  // "캡스톤디자인(경제)"처럼 끝에 괄호가 붙으면 괄호 앞 말로 고른다.
  const ch = word.trim().replace(/\s*\([^)]*\)$/, '').slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  // 한글이 아니면 숫자·영문의 끝소리로 어림한다(예: 3 → 삼, L → 엘).
  if (code < 0 || code > 11171) return /[013678LMNR]$/i.test(ch);
  const jong = code % 28;
  return forRo ? jong !== 0 && jong !== 8 : jong !== 0; // '으로'는 ㄹ받침 뒤에서 '로'
}
export const eun = (w: string) => `${w}${hasFinalConsonant(w) ? '은' : '는'}`;
export const iga = (w: string) => `${w}${hasFinalConsonant(w) ? '이' : '가'}`;
export const eul = (w: string) => `${w}${hasFinalConsonant(w) ? '을' : '를'}`;
export const ro = (w: string) => `${w}${hasFinalConsonant(w, true) ? '으로' : '로'}`;
export const gwa = (w: string) => `${w}${hasFinalConsonant(w) ? '과' : '와'}`;
export const ieyo = (w: string) => `${w}${hasFinalConsonant(w) ? '이에요' : '예요'}`;
