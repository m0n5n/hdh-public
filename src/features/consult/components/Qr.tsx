'use client';

// 상담 카드 공유 링크의 QR. qrcode-generator(MIT, 의존 없음)로 칸을 만들고 SVG로 그린다.
// 오류 정정은 L(7%)로 두어 같은 주소에서 칸 수를 가장 적게 한다(화면·인쇄에서 읽는 용도).
import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { ko } from '@/content/ko';

export function Qr({ text, size = 176 }: { text: string; size?: number }) {
  const qr = useMemo(() => {
    try {
      const q = qrcode(0, 'L');
      q.addData(text, 'Byte');
      q.make();
      const n = q.getModuleCount();
      let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
      return { n: n + 8, d };
    } catch {
      return null;
    }
  }, [text]);
  if (!qr) return <p className="text-caption text-danger">{ko.consult.qrTooLong}</p>;
  return (
    <svg viewBox={`0 0 ${qr.n} ${qr.n}`} width={size} height={size} role="img" aria-label={ko.consult.qrLabel} shapeRendering="crispEdges" className="rounded-box bg-card">
      <rect width={qr.n} height={qr.n} className="fill-card" />
      <path d={qr.d} className="fill-ink" />
    </svg>
  );
}
