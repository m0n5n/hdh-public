// 직접 그린 입체(등각) 일러스트 여섯 개(D-013 L-2): 길 위의 이정표(로드맵), 학사모(졸업), 체크리스트, 말풍선 두 개(상담), 달력, 책 더미.
// 빈 화면·첫 화면·완료 화면에 쓴다. 색은 tokens.css 토큰(fill-*·stroke-*)만, 선은 아이콘과 같은 굵기(1.75), 면은 2~3색(윗면 가장 옅게, 왼쪽 중간, 오른쪽 진하게).
// 학교 로고·건물·남의 캐릭터는 그리지 않는다. 꾸밈이라 화면 낭독기에는 숨긴다(aria-hidden).
// float를 주면 아주 느리게 위아래 2px 떠 있다(hdh-float, 4초). 한 화면에 하나만 쓰고, 움직임 줄이기면 멈춘다(globals.css).

export type IllustrationName = 'signpost' | 'cap' | 'checklist' | 'chat' | 'calendar' | 'books';
export const ILLUSTRATIONS: readonly IllustrationName[] = ['signpost', 'cap', 'checklist', 'chat', 'calendar', 'books'];

/** 면 세 가지 색(윗면·왼쪽·오른쪽). Tailwind가 찾을 수 있게 클래스 이름을 통째로 적는다 */
type Faces = readonly [top: string, left: string, right: string];
const BLUE: Faces = ['fill-tint', 'fill-blue-soft', 'fill-blue'];
const SKY: Faces = ['fill-card', 'fill-sky', 'fill-blue-soft'];
const TEAL: Faces = ['fill-cat-teal-bg', 'fill-cat-teal-line', 'fill-cat-teal-solid'];
const ORANGE: Faces = ['fill-cat-orange-bg', 'fill-cat-orange-line', 'fill-cat-orange-solid'];
const PAPER: Faces = ['fill-card', 'fill-tint2', 'fill-line-soft'];

const S = 'stroke-deep';
const W = 1.75;

/** 등각 좌표(x 오른쪽 아래, y 왼쪽 아래, z 위) → 그림 좌표. 원점은 (60, 58) */
const iso = (x: number, y: number, z = 0): [number, number] => [60 + (x - y) * 0.866, 58 + (x + y) * 0.5 - z];
const pts = (list: [number, number, number][]) => list.map(([x, y, z]) => iso(x, y, z).map((v) => v.toFixed(1)).join(',')).join(' ');

/** 상자 하나: (x, y, z)에서 폭 w(x쪽)·깊이 d(y쪽)·높이 h. 보이는 세 면만 그린다 */
function Box({ x, y, z = 0, w, d, h, faces }: { x: number; y: number; z?: number; w: number; d: number; h: number; faces: Faces }) {
  const top = pts([
    [x, y, z + h],
    [x + w, y, z + h],
    [x + w, y + d, z + h],
    [x, y + d, z + h],
  ]);
  const left = pts([
    [x, y + d, z],
    [x + w, y + d, z],
    [x + w, y + d, z + h],
    [x, y + d, z + h],
  ]);
  const right = pts([
    [x + w, y, z],
    [x + w, y + d, z],
    [x + w, y + d, z + h],
    [x + w, y, z + h],
  ]);
  return (
    <g className={S} strokeWidth={W} strokeLinejoin="round">
      <polygon points={left} className={faces[1]} />
      <polygon points={right} className={faces[2]} />
      <polygon points={top} className={faces[0]} />
    </g>
  );
}

/** 윗면(z) 위의 선: 체크 표시·줄 */
function TopLine({ path, z, className = S, width = W }: { path: [number, number][]; z: number; className?: string; width?: number }) {
  const d = path.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${iso(x, y, z).map((v) => v.toFixed(1)).join(' ')}`).join(' ');
  return <path d={d} fill="none" className={className} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
}

/** 오른쪽 면(x = 상수) 위의 선 */
function SideLine({ x, path, className = S }: { x: number; path: [number, number][]; className?: string }) {
  const d = path.map(([y, z], i) => `${i === 0 ? 'M' : 'L'}${iso(x, y, z).map((v) => v.toFixed(1)).join(' ')}`).join(' ');
  return <path d={d} fill="none" className={className} strokeWidth={W} strokeLinecap="round" strokeLinejoin="round" />;
}

/** 바닥 그림자(타원). 그림 아래에 아주 옅게 */
const Ground = () => <ellipse cx="60" cy="86" rx="40" ry="9" className="fill-line-soft" />;

function Signpost() {
  return (
    <>
      <Ground />
      {/* 바닥 판과 그 위를 지나가는 길 */}
      <Box x={-30} y={-6} w={60} d={34} h={4} faces={SKY} />
      <TopLine path={[[-26, 20], [-6, 12], [10, 16], [26, 4]]} z={4} className="stroke-blue" width={3} />
      {/* 기둥과 두 방향 표지판 */}
      <Box x={-2} y={4} w={4} d={4} h={50} faces={PAPER} />
      <Box x={2} y={2} w={24} d={3} h={9} z={38} faces={BLUE} />
      <Box x={-24} y={9} w={22} d={3} h={9} z={24} faces={TEAL} />
    </>
  );
}

function Cap() {
  return (
    <>
      <Ground />
      {/* 모자 몸통과 위의 네모 판, 술 */}
      <Box x={-16} y={-16} w={32} d={32} h={26} faces={BLUE} />
      <Box x={-30} y={-30} w={60} d={60} h={4} z={26} faces={['fill-blue', 'fill-deep', 'fill-deep']} />
      <path d={`M${iso(0, 0, 30).join(' ')} L${iso(28, 0, 28).join(' ')} L${iso(28, 0, 12).join(' ')}`} fill="none" className="stroke-cat-orange-solid" strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={iso(0, 0, 30)[0]} cy={iso(0, 0, 30)[1]} r="2.5" className="fill-cat-orange-solid stroke-deep" strokeWidth={W} />
      <Box x={26} y={-3} w={5} d={5} h={7} z={6} faces={ORANGE} />
    </>
  );
}

function Checklist() {
  return (
    <>
      <Ground />
      {/* 받침판 위 종이 한 장, 줄마다 체크 */}
      <Box x={-28} y={-22} w={56} d={44} h={4} faces={BLUE} />
      <Box x={-24} y={-18} w={48} d={36} h={2} z={4} faces={PAPER} />
      {[-10, 0, 10].map((y, i) => (
        <g key={y}>
          <TopLine path={[[-18, y], [-14, y + 3], [-9, y - 4]]} z={6} className={i < 2 ? 'stroke-cat-teal-solid' : 'stroke-line'} width={2.25} />
          <TopLine path={[[-4, y], [16, y]]} z={6} className="stroke-line" width={2.25} />
        </g>
      ))}
      <Box x={-8} y={-24} w={16} d={6} h={5} z={4} faces={TEAL} />
    </>
  );
}

function Chat() {
  return (
    <>
      <Ground />
      {/* 뒤의 큰 말풍선(파랑)과 앞의 작은 말풍선(청록). 꼬리와 점 세 개 */}
      <Box x={-30} y={-10} w={36} d={10} h={30} z={22} faces={BLUE} />
      <polygon points={pts([[-22, 0, 22], [-14, 0, 22], [-24, 0, 12]])} className="fill-blue-soft stroke-deep" strokeWidth={W} strokeLinejoin="round" />
      <Box x={2} y={8} w={30} d={10} h={24} z={6} faces={TEAL} />
      <polygon points={pts([[26, 18, 6], [32, 18, 6], [34, 18, -4]])} className="fill-cat-teal-line stroke-deep" strokeWidth={W} strokeLinejoin="round" />
      {[10, 17, 24].map((x) => (
        <circle key={x} cx={iso(x, 18, 18)[0]} cy={iso(x, 18, 18)[1]} r="2" className="fill-card" />
      ))}
    </>
  );
}

function Calendar() {
  return (
    <>
      <Ground />
      {/* 세워 둔 달력: 머리(파랑) + 종이, 오른쪽 면에 날짜 칸 */}
      <Box x={-4} y={-30} w={10} d={56} h={44} faces={PAPER} />
      <Box x={-4} y={-30} w={10} d={56} h={10} z={44} faces={BLUE} />
      {[-22, -6, 10].map((y) => (
        <Box key={y} x={1} y={y} w={2} d={3} h={10} z={50} faces={ORANGE} />
      ))}
      {[34, 24, 14].map((z) =>
        [-24, -12, 0, 12].map((y) => <SideLine key={`${y}-${z}`} x={6} path={[[y, z], [y + 7, z]]} className={y === 0 && z === 24 ? 'stroke-cat-orange-solid' : 'stroke-line'} />),
      )}
    </>
  );
}

function Books() {
  return (
    <>
      <Ground />
      {/* 책 세 권: 아래 파랑, 가운데 청록(조금 돌려 놓은 느낌으로 어긋나게), 위 주황 */}
      <Box x={-26} y={-16} w={52} d={32} h={9} faces={BLUE} />
      <SideLine x={26} path={[[-12, 4.5], [12, 4.5]]} className="stroke-card" />
      <Box x={-22} y={-20} w={46} d={30} h={8} z={9} faces={TEAL} />
      <SideLine x={24} path={[[-16, 13], [6, 13]]} className="stroke-card" />
      <Box x={-18} y={-12} w={38} d={24} h={7} z={17} faces={ORANGE} />
      <SideLine x={20} path={[[-8, 20.5], [8, 20.5]]} className="stroke-card" />
    </>
  );
}

const ART: Record<IllustrationName, () => React.JSX.Element> = { signpost: Signpost, cap: Cap, checklist: Checklist, chat: Chat, calendar: Calendar, books: Books };

export function Illustration({ name, size = 120, float = false, className = '' }: { name: IllustrationName; size?: number; /** 아주 느리게 떠 있기(한 화면에 하나만) */ float?: boolean; className?: string }) {
  const Art = ART[name];
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} aria-hidden className={`overflow-visible ${float ? 'hdh-float' : ''} ${className}`}>
      <Art />
    </svg>
  );
}
