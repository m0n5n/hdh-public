// 운영 화면의 CSV 내려받기. 엑셀이 한글을 알아보도록 BOM을 붙인다. 막힌 환경이면 false.
/** CSV 칸: 쉼표·따옴표·줄바꿈은 따옴표로 감싸고, 수식으로 읽힐 글자로 시작하면 작은따옴표를 붙인다 */
const cell = (x: string | number) => {
  const v = String(x);
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
export const csvOf = (rows: readonly (readonly (string | number)[])[]): string => rows.map((r) => r.map(cell).join(',')).join('\n');

export const saveCsv = (name: string, text: string): boolean => saveText(name, '\uFEFF' + text, 'text/csv;charset=utf-8');

export function saveText(name: string, text: string, type = 'application/json;charset=utf-8'): boolean {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    return true;
  } catch {
    return false;
  }
}
