// 전 · 후 그림(AN-4): 넓은 화면은 두 선, 좁은 화면은 학기마다 한 줄. 그대로 가는 전공은 자리 색(제1 파랑 · 제2 호박), 새 전공은 초록, 옛 전공은 회색.
import { CATEGORY, type HueClasses } from '@/components/palette';
import { ko } from '@/content/ko';
import type { ChangeLine } from '../line';

const t = ko.change.line;
const KEEP = { primary: CATEGORY.blue, secondary: CATEGORY.amber } as const;
const NEW = CATEGORY.green;
const OLD = { solid: 'bg-muted', text: 'text-muted' } as const;
const H = 300;
const TOP = 104;
const BOTTOM = 196;

function Names({ list, className }: { list: string[]; className?: string }) {
  if (list.length === 0) return null;
  return (
    <span className={`block text-small font-semibold leading-tight text-ink ${className ?? ''}`}>
      {/* 괄호가 붙은 긴 이름은 괄호 앞에서 줄을 바꾼다 */}
      <span className="line-clamp-2">{list[0].replace(/(.)\(/, '$1\u200b(')}</span>
      {list.length > 1 && <span className="block font-normal text-muted">{t.more(list.length - 1)}</span>}
    </span>
  );
}

const Stop = ({ hue, filled, x, y }: { hue: Pick<HueClasses, 'solid'>; filled: boolean; x: number; y: number }) => (
  <span aria-hidden className={`absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ${hue.solid}`} style={{ left: `${x}%`, top: y }}>
    {!filled && <span className="h-2.5 w-2.5 rounded-full bg-white" />}
  </span>
);

const Plate = ({ hue, children }: { hue: Pick<HueClasses, 'solid'>; children: string }) => <span className={`inline-flex max-w-full rounded-chip px-2 py-1 text-caption font-bold text-on-blue ${hue.solid}`}>{children}</span>;

export function ChangeLines({ line, goal }: { line: ChangeLine; goal: string }) {
  const n = line.stops.length;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const keepHue = line.keep ? KEEP[line.keep.role] : null;
  const from = x(line.startsAt - 1);
  const to = x(line.startsAt);
  return (
    <figure className="mb-6 rounded-panel bg-band p-4 lg:p-6" data-change-lines aria-label={t.label(line.from, line.to)}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {line.keep && keepHue && <Plate hue={keepHue}>{line.keep.name}</Plate>}
        <Plate hue={OLD}>{line.from}</Plate>
        <span aria-hidden className="text-muted">→</span>
        <Plate hue={NEW}>{line.to}</Plate>
        <span className="ml-auto text-caption font-bold text-deep">{goal}</span>
      </div>

      {/* 넓은 화면: 두 선 */}
      <ol className="relative hidden lg:block" style={{ height: H }}>
        <li aria-hidden className="contents">
          {line.keep && keepHue && <span className={`absolute left-0 right-0 h-2 -translate-y-1/2 rounded-full ${keepHue.solid}`} style={{ top: TOP }} />}
          <span className={`absolute left-0 h-2 -translate-y-1/2 rounded-full ${OLD.solid} opacity-60`} style={{ top: BOTTOM, width: `${from}%` }} />
          <svg className={`absolute ${NEW.text}`} style={{ left: `${from}%`, width: `${to - from}%`, top: 0, height: H }} viewBox={`0 0 100 ${H}`} preserveAspectRatio="none">
            <path d={`M0 ${line.keep ? TOP : BOTTOM} C 45 ${line.keep ? TOP : BOTTOM} 50 ${BOTTOM} 100 ${BOTTOM}`} fill="none" stroke="currentColor" strokeWidth={8} vectorEffect="non-scaling-stroke" />
          </svg>
          <span className={`absolute right-0 h-2 -translate-y-1/2 rounded-full ${NEW.solid}`} style={{ top: BOTTOM, left: `${to}%` }} />
        </li>
        {line.stops.map((s, i) => {
          const hue = i < line.startsAt ? OLD : NEW;
          return (
            <li key={s.term} className="contents">
              <span className="absolute -translate-x-1/2 px-1 text-center" style={{ left: `${x(i)}%`, width: `${100 / n}%`, bottom: H - TOP + 16 }}>
                <Names list={s.keep} />
              </span>
              {s.keep.length > 0 && keepHue && <Stop hue={keepHue} filled={s.done} x={x(i)} y={TOP} />}
              <span className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-chip px-2 py-1 text-caption font-bold tabular-nums ${s.now ? 'bg-ink text-white' : 'text-muted'}`} style={{ left: `${x(i)}%`, top: (TOP + BOTTOM) / 2 }}>
                {s.now ? t.now(s.label) : s.label}
              </span>
              {s.change.length > 0 && <Stop hue={hue} filled={s.done} x={x(i)} y={BOTTOM} />}
              <span className="absolute -translate-x-1/2 px-1 text-center" style={{ left: `${x(i)}%`, width: `${100 / n}%`, top: BOTTOM + 16 }}>
                <Names list={s.change} />
              </span>
            </li>
          );
        })}
      </ol>

      {/* 좁은 화면: 지금 학기부터 학기마다 한 줄 */}
      <ol className="space-y-3 lg:hidden">
        {line.stops
          .filter((s) => !s.done)
          .map((s) => (
            <li key={s.term} className="flex gap-3">
              <span className={`w-16 flex-none text-caption font-bold tabular-nums ${s.now ? 'text-ink' : 'text-muted'}`}>{s.now ? t.now(s.label) : s.label}</span>
              <span className="min-w-0 flex-1 space-y-1 text-caption text-ink">
                {[
                  { list: s.keep, hue: keepHue },
                  { list: s.change, hue: s.now ? OLD : NEW },
                ].map(
                  ({ list, hue }, k) =>
                    list.length > 0 &&
                    hue && (
                      <span key={k} className="flex items-start gap-2">
                        <span aria-hidden className={`mt-1.5 h-2 w-2 flex-none rounded-full ${hue.solid}`} />
                        <span className="min-w-0 flex-1">{list.join(', ')}</span>
                      </span>
                    ),
                )}
                {s.keep.length + s.change.length === 0 && <span className="text-muted">{t.none}</span>}
              </span>
            </li>
          ))}
      </ol>
    </figure>
  );
}
