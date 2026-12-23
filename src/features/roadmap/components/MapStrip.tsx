'use client';

// 작은 지도(RM-3): 한 장 지도와 같은 값(RoadmapMapView)을 학기 열 × 줄 4개의 표로 작게 그린다. 누르는 것이 없는 읽기용이 기본이다.
// 쓰는 곳: 한 장으로 내보내기(포트폴리오·인쇄), 선배·추천 로드맵과 나란히 보기, 내 로드맵 여러 개 나란히 보기.
// detail이면 칸마다 대표 항목 이름까지(인쇄용), 아니면 숫자(학점·포인트·개수)만. diff에 든 칸은 점선 테두리로 표시하고, onTake를 주면 그 칸에 "이것만 가져오기".
import { ko } from '@/content/ko';
import { Icon } from '@/components/icons';
import { LANES, cellKey, type CellState, type LaneId, type MapCell, type RoadmapMapView } from '../map';

const m = ko.roadmapMap;
const sh = ko.roadmapSheet;
const FACE: Record<CellState, string> = { done: 'bg-band text-muted', enrolled: 'bg-tint text-ink', planned: 'bg-card text-ink', empty: 'text-muted' };

const cellText = (c: MapCell): string => (c.state === 'empty' ? '–' : (c.summary ?? sh.count(c.names.length)));

export function MapStrip({
  view,
  caption,
  detail = false,
  after = false,
  diff,
  onTake,
}: {
  view: RoadmapMapView;
  /** 표 이름(화면 낭독기·표 위 글자) */
  caption: string;
  /** 칸마다 대표 항목 이름까지 */
  detail?: boolean;
  /** 표 아래에 졸업 후 5년과 목표 한 줄 */
  after?: boolean;
  /** 다른 칸("학기:줄") */
  diff?: ReadonlySet<string>;
  /** 다른 칸을 눌러 그 칸만 가져오기(지금 학기 이후의 비어 있지 않은 칸만) */
  onTake?: (term: number, lane: LaneId) => void;
}) {
  return (
    <div data-map-strip className="min-w-0">
      {/* relative: 표 안의 화면 낭독기용 글자(sr-only, absolute)가 스크롤 칸 밖으로 새어 문서에 가로 스크롤을 만들지 않게 가둔다 */}
      <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full min-w-[560px] table-fixed border-separate border-spacing-0.5 text-left text-small">
          <caption className="mb-1 text-left text-caption font-bold text-deep">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="w-14 px-1 py-1 font-bold text-muted">
                <span className="sr-only">{m.tableTerm}</span>
              </th>
              {view.terms.map((t) => (
                <th key={t.term} scope="col" className={`px-1 py-1 text-center font-bold tabular-nums ${t.now ? 'text-blue' : 'text-deep'}`}>
                  {t.short}
                  <span className="sr-only">
                    {' '}
                    {t.title}
                    {t.now ? ` · ${m.now}` : ''}
                  </span>
                  {detail && <span className="block font-normal text-muted">{t.calendar}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LANES.map((lane) => (
              <tr key={lane} className="align-top">
                <th scope="row" className="px-1 py-1 font-bold text-muted">
                  {m.laneShort[lane]}
                </th>
                {view.terms.map((t) => {
                  const c = t.cells[lane];
                  const differs = diff?.has(cellKey(t.term, lane)) ?? false;
                  const takeable = !!onTake && differs && !t.past && c.state !== 'empty';
                  return (
                    <td key={t.term} data-strip-cell={cellKey(t.term, lane)} data-differs={differs ? '' : undefined} className={`rounded-chip border px-1 py-1 ${FACE[c.state]} ${differs ? 'border-dashed border-warn' : c.state === 'empty' ? 'border-transparent' : 'border-line-soft'}`}>
                      <span className="block truncate text-center font-bold tabular-nums">
                        {c.state === 'done' && <span className="sr-only">{m.state.done} </span>}
                        {cellText(c)}
                      </span>
                      {detail &&
                        c.chips.map((x) => (
                          <span key={x.key} title={x.name} className="block truncate">
                            {x.name}
                          </span>
                        ))}
                      {detail && c.more > 0 && <span className="block text-muted">{m.more(c.more)}</span>}
                      {takeable && (
                        <button type="button" onClick={() => onTake(t.term, lane)} aria-label={sh.side.takeAria(t.title, m.lanes[lane])} title={sh.side.take} className="hdh-press mx-auto mt-0.5 flex min-h-[44px] w-full items-center justify-center rounded-chip text-blue">
                          <Icon name="download" size={16} />
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {after && (
        <dl className="mt-2 grid gap-x-4 gap-y-1 text-small sm:grid-cols-[auto_1fr]">
          {view.after
            .filter((a) => a.text.trim())
            .map((a) => (
              <div key={a.year} className="contents">
                <dt className="font-bold text-muted">
                  {m.after} {a.label}
                </dt>
                <dd className="text-ink" data-map-after={a.year}>{a.text}</dd>
              </div>
            ))}
          <div className="contents">
            <dt className="font-bold text-blue">{m.goal}</dt>
            <dd className="font-bold text-deep">{view.goal ?? '–'}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
