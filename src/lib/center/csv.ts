// 표 읽기: 쉼표로 나눈 CSV와 엑셀 · 한셀 · 구글 시트에서 복사한 표(탭으로 나눈 글). 변환 명령(scripts/*.mts)과 운영 대시보드의 자료 관리가 같이 쓴다.
// 다른 소스 파일을 가져오지 않는다(Node가 바로 실행하는 변환 명령에서도 쓴다).
/** 따옴표, 쉼표, 줄바꿈이 든 칸까지 읽는 CSV 해석기(RFC 4180). */
export function parseCsv(text: string, separator = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === separator) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** UTF-8로 읽다가 깨지면 한글 Windows 엑셀의 CP949(EUC-KR)로 다시 읽는다. */
export function decode(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  return utf8.includes('�') ? new TextDecoder('euc-kr').decode(bytes) : utf8;
}

/** 복사한 표면 탭, 아니면 쉼표로 나눈다(첫 줄에 탭이 있는지로 정한다) */
export function parseTable(text: string): string[][] {
  const first = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  return parseCsv(text, first.includes('\t') ? '\t' : ',');
}
