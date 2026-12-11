// 화면 문구(src/content/ko.ts)의 글자 수 합계(D-016 덜어내기 측정).
// 문자열 리터럴과 템플릿 문자열의 글자 부분(${…} 제외)만 센다. 주석·키 이름·코드는 세지 않는다. 공백은 뺀다.
// 사용: node --experimental-strip-types scripts/ko-length.mts [파일] [--top 20]
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--top') ?? 'src/content/ko.ts';
const topIndex = args.indexOf('--top');
const top = topIndex >= 0 ? Number(args[topIndex + 1] ?? 20) : 0;
const text = readFileSync(file, 'utf8');
const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
const pieces: { line: number; text: string }[] = [];
const count = (s: string) => s.replace(/\s/g, '').length;
function visit(node: ts.Node) {
  // 객체 키로 쓴 문자열('calendar-deadline': …)은 문구가 아니다
  const isKey = !!node.parent && ts.isPropertyAssignment(node.parent) && node.parent.name === node;
  if (!isKey && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) pieces.push({ line: src.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: node.text });
  else if (ts.isTemplateExpression(node)) {
    const parts = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
    pieces.push({ line: src.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: parts.join('') });
  }
  // import 경로는 문구가 아니다
  if (ts.isImportDeclaration(node)) return;
  ts.forEachChild(node, visit);
}
visit(src);
const total = pieces.reduce((a, p) => a + count(p.text), 0);
console.log(`${file}: 문구 ${pieces.length}개 · 글자 ${total}자(공백 제외)`);
if (top > 0)
  [...pieces]
    .sort((a, b) => count(b.text) - count(a.text))
    .slice(0, top)
    .forEach((p) => console.log(`${String(count(p.text)).padStart(4)}  ${p.line}: ${p.text}`));
