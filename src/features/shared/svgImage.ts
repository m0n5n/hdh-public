// 화면 밖에서 그린 SVG를 그림(PNG)으로 저장할 때 쓰는 도구: 글자 감싸기, 줄 나누기, 저장. 로드맵 한 장(onePage.ts)과 상담 준비 카드가 쓴다.
export const escapeXml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** 글자 수로 줄을 나눈다(한글 한 글자 = 1, 영문·숫자 = 0.55로 어림). 띄어쓰기에서 먼저 끊는다 */
export function wrapText(text: string, maxUnits: number): string[] {
  const unit = (ch: string) => (/[\u0000-ÿ]/.test(ch) ? 0.55 : 1);
  const lines: string[] = [];
  let line = '';
  let width = 0;
  for (const word of text.split(/(\s+)/)) {
    const ww = [...word].reduce((a, ch) => a + unit(ch), 0);
    if (width + ww > maxUnits && line.trim()) {
      lines.push(line.trim());
      line = '';
      width = 0;
      if (/^\s+$/.test(word)) continue;
    }
    if (ww > maxUnits) {
      for (const ch of word) {
        if (width + unit(ch) > maxUnits) {
          lines.push(line);
          line = '';
          width = 0;
        }
        line += ch;
        width += unit(ch);
      }
      continue;
    }
    line += word;
    width += ww;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

/** SVG → PNG(canvas)를 이 기기에서 만들어 내려받는다. 실패하면 false */
export async function savePng(svg: string, width: number, height: number, fileName: string): Promise<boolean> {
  try {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('image'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  } catch {
    return false;
  }
}
