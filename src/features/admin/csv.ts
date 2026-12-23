// 운영 화면의 CSV 내려받기. 엑셀이 한글을 알아보도록 BOM을 붙인다. 막힌 환경이면 false.
export function saveCsv(name: string, text: string): boolean {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    return true;
  } catch {
    return false;
  }
}
