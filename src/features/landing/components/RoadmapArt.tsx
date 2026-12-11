// 진로 로드맵 그림(W-2, D-022): 왼쪽 아래 캠퍼스에서 시작한 길이 굽이치며 올라가고, 길 위에 학기 표지판 8개(1-1 … 4-2),
// 가운데 갈림길(트랙 변경), 끝에 졸업 문과 그 너머 도시. 직접 그린 등각 투영 느낌의 인라인 SVG다(남색·하늘색·흰색 + 포인트 한 색).
// 학교 로고·실제 건물 모양·사람은 그리지 않는다. 색은 토큰(Tailwind fill-*/stroke-* 클래스)만 쓴다.
// lit: 켜진 표지판 수(기본 8, 로그인 뒤 화면에서는 마친 학기까지). animate: 처음 열릴 때 길이 그려지고 표지판이 1-1부터 차례로 켜진다(한 번, globals.css hdh-road·hdh-sign).
// 움직임 줄이기에서는 다 켜진 멈춘 그림.
import type { CSSProperties } from 'react';

const SIGNS: readonly { x: number; y: number; label: string }[] = [
  { x: 150, y: 398, label: '1-1' },
  { x: 236, y: 368, label: '1-2' },
  { x: 206, y: 312, label: '2-1' },
  { x: 270, y: 268, label: '2-2' },
  { x: 350, y: 252, label: '3-1' },
  { x: 430, y: 236, label: '3-2' },
  { x: 486, y: 186, label: '4-1' },
  { x: 500, y: 126, label: '4-2' },
];

const ROAD = 'M96 420 C 200 420, 270 372, 214 336 S 250 262, 340 262 S 500 250, 484 196 S 470 116, 560 96';
const FORK = 'M300 266 C 286 236, 250 222, 226 196';

/** 등각 상자 하나: 밑면 가운데 (cx, cy), 반폭 a, 높이 h. 윗면·왼쪽·오른쪽 세 면 */
function Box({ cx, cy, a, h, top, left, right }: { cx: number; cy: number; a: number; h: number; top: string; left: string; right: string }) {
  const b = a / 2;
  const p = (pts: number[][]) => pts.map((q) => q.join(',')).join(' ');
  return (
    <g>
      <polygon className={left} points={p([[cx - a, cy - h], [cx, cy - h + b], [cx, cy + b], [cx - a, cy]])} />
      <polygon className={right} points={p([[cx + a, cy - h], [cx, cy - h + b], [cx, cy + b], [cx + a, cy]])} />
      <polygon className={top} points={p([[cx, cy - h - b], [cx + a, cy - h], [cx, cy - h + b], [cx - a, cy - h]])} />
    </g>
  );
}

export function RoadmapArt({ lit = 8, animate = false, label, className = '' }: { lit?: number; animate?: boolean; /** 그림 설명(없으면 장식으로 숨긴다) */ label?: string; className?: string }) {
  return (
    <svg viewBox="0 0 640 480" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={`h-auto w-full ${className}`} data-roadmap-art data-animate={animate ? '' : undefined}>
      {/* 바닥 그림자 면 */}
      <ellipse cx="320" cy="430" rx="290" ry="40" className="fill-tint" />
      {/* 도시(졸업 너머) */}
      <g opacity="0.9">
        <Box cx={584} cy={70} a={16} h={46} top="fill-tint" left="fill-blue-soft" right="fill-sky" />
        <Box cx={612} cy={84} a={13} h={30} top="fill-tint" left="fill-blue-soft" right="fill-sky" />
        <Box cx={556} cy={62} a={11} h={26} top="fill-tint" left="fill-blue-soft" right="fill-sky" />
      </g>
      {/* 캠퍼스(출발) */}
      <Box cx={78} cy={410} a={44} h={38} top="fill-card" left="fill-blue-soft" right="fill-sky" />
      <Box cx={78} cy={372} a={22} h={20} top="fill-card" left="fill-blue" right="fill-needle" />
      <Box cx={136} cy={436} a={20} h={16} top="fill-card" left="fill-blue-soft" right="fill-sky" />
      {/* 길: 바깥(넓은 옅은 띠) + 가운데 점선 */}
      <path d={ROAD} fill="none" strokeWidth="30" strokeLinecap="round" className="stroke-sky" />
      <path d={ROAD} fill="none" strokeWidth="22" strokeLinecap="round" pathLength={1} className="hdh-road stroke-card" />
      <path d={ROAD} fill="none" strokeWidth="2" strokeDasharray="2 10" strokeLinecap="round" className="stroke-blue-soft" />
      {/* 갈림길(트랙 변경) */}
      <path d={FORK} fill="none" strokeWidth="14" strokeLinecap="round" className="stroke-sky" />
      <path d={FORK} fill="none" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" className="stroke-blue-soft" />
      <g>
        <rect x="196" y="170" width="54" height="22" rx="6" className="fill-warn-bg stroke-warn-line" />
        <path d="M208 181h22m-6-5 6 5-6 5M238 176l-6 5 6 5" fill="none" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="stroke-warn" />
      </g>
      {/* 학기 표지판 */}
      {SIGNS.map((s, i) => {
        const on = i < lit;
        const style = { '--sign-delay': `${400 + i * 150}ms` } as CSSProperties;
        return (
          <g key={s.label} className={on ? 'hdh-sign' : undefined} style={on ? style : undefined} opacity={on ? undefined : 0.35}>
            <line x1={s.x} y1={s.y} x2={s.x} y2={s.y - 30} strokeWidth="3" strokeLinecap="round" className="stroke-deep" />
            <rect x={s.x - 20} y={s.y - 52} width="40" height="24" rx="7" className={on ? 'fill-blue' : 'fill-card stroke-line'} />
            <text x={s.x} y={s.y - 35} textAnchor="middle" fontSize="13" fontWeight="800" className={on ? 'fill-on-blue' : 'fill-muted'}>
              {s.label}
            </text>
          </g>
        );
      })}
      {/* 졸업 문 */}
      <g>
        <path d="M540 108v-44a22 22 0 0 1 44 0v44" fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-deep" />
        <path d="M548 108v-42a14 14 0 0 1 28 0v42" className="fill-needle" opacity="0.45" />
        <path d="M562 26l22 9-22 9-22-9z" className="fill-deep" />
        <path d="M576 38v12" strokeWidth="2" strokeLinecap="round" className="stroke-deep" />
      </g>
    </svg>
  );
}
