'use client';

// 트랙 이수 현황판(/status 맨 위)과 진로 로드맵 위쪽의 작은 요약.
// 숫자·문장·막대 길이는 모두 boardViewModel이 만든다. 이 파일은 그리기와 "로드맵에 넣기"만 한다.
import { useId, useMemo, useState } from 'react';
import { PageInfoPortal } from '@/components/pageInfo';
import { BigNumber, Button, Card, Chip, Collapse, MoreChip, SegBar, Segmented, Tag } from '@/components/ui';
import { CountUp, DrawCheck } from '@/components/motion';
import { FlipBadge, useFirstTime } from '@/components/celebrate';
import { Morph, morphUpdate } from '@/components/depth';
import { CATEGORY, TOTAL } from '@/components/palette';
import type { CategoryHue } from '@/lib/curriculum/hues';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';
import { cur, useApp } from '@/features/demo/state';
import { inSessionToday } from '@/features/demo/data';
import { termBasis, withCourse, type Roadmap } from '@/lib/roadmap';
import { defaultBasisMode } from '../basis';
import { buildCreditsBoard, type BoardCard, type BoardCourse, type BoardMode, type BoardNotice } from '../boardViewModel';
import { CourseStyleSection, StyleChips } from '@/features/courseStyle/components/CourseStyle';

const b = ko.board;

/** 이수 현황판 값과 보기 전환(직전 학기·이번 학기 포함·로드맵대로), "로드맵에 넣기". 이수 현황 화면이 맨 위 숫자와 접힌 줄에 같이 쓴다(D-016 P-5) */
export function useCreditsBoard() {
  const { student, representative, updateRoadmap, showToast, log } = useApp();
  // 기본 기준(Y-1): 지금 다니는 학기가 있으면 "이번 학기 포함", 없으면 "직전 학기"(features/status/basis.ts defaultBasisMode). 고르면 그 기준
  const [picked, setMode] = useState<BoardMode | null>(null);
  const inSession = useMemo(() => inSessionToday(), []);
  const mode = picked ?? defaultBasisMode(termBasis(student, representative, inSession).current ? ['now', 'current', 'plan'] : ['now', 'plan']);
  const board = useMemo(() => buildCreditsBoard(student, representative, cur, mode, undefined, inSession), [student, representative, mode, inSession]);
  const pick = (m: BoardMode) => {
    setMode(m);
    log('board_mode', { mode: m });
  };
  const add = (course: BoardCourse) => {
    if (!course.addTo) return;
    const { term, area, toast } = course.addTo;
    updateRoadmap(representative.id, (r) => withCourse(r, term, course.code, area));
    log('board_add_course', { code: course.code, term });
    showToast(toast);
  };
  return { board, pick, add };
}

/** 보기 전환(작은 세그먼트 하나). 기준 문장은 화면 낭독기에만(추가 요청 2) */
export function BoardModeSwitch({ board, onPick }: { board: ReturnType<typeof buildCreditsBoard>; onPick: (m: BoardMode) => void }) {
  return (
    <>
      <Segmented label={b.modeLabel} value={board.mode} options={board.modes.map((m) => ({ id: m, label: ko.termBasis.mode[m] }))} onChange={onPick} />
      <p className="sr-only" aria-live="polite">
        {board.modeCaption}
      </p>
    </>
  );
}

/** 적용 학번·과목표 출처와 과목표 링크(D-016 P-2): 화면 머리 ⓘ → 기준·출처 시트 안으로 */
export function BoardSource({ board }: { board: ReturnType<typeof buildCreditsBoard> }) {
  return (
    <PageInfoPortal>
      <p className="flex flex-wrap items-center gap-x-2" data-board-source>
        <span>
          {ko.statusScreen.requirementsBasis(board.basis)} · {board.source.text}
        </span>
        {board.source.links.map((l) => (
          <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-blue underline underline-offset-2">
            {l.label}
            <Icon name="external" size={16} />
            <span className="sr-only">{ko.ui.newWindow}</span>
          </a>
        ))}
      </p>
    </PageInfoPortal>
  );
}

/** 막대 색 안내(이수·수강 중·계획·남음). 트랙 줄을 펼친 안에서 한 번 */
export function BoardLegend() {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-small text-muted" aria-hidden>
      <Legend swatch={TOTAL.solid} text={b.legend.earned} />
      <Legend swatch={TOTAL.mid ?? TOTAL.soft} text={b.legend.enrolled} />
      <Legend swatch={TOTAL.soft} text={b.legend.planned} />
      <Legend swatch={`border border-line ${TOTAL.bg}`} text={b.legend.remaining} />
    </ul>
  );
}

function Legend({ swatch, text }: { swatch: string; text: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`h-2 w-4 rounded-full ${swatch}`} />
      {text}
    </li>
  );
}

interface WideActions {
  modeText: string;
  onMode: () => void;
  onRequirements: () => void;
}

/** 휴대폰에서 처음에 보일 남은 과목 수(나머지는 "더 보기") */
const FIRST_COURSES = 3;

export function TrackCard({ card, onAdd, onChange, wide, bare = false }: { card: BoardCard; onAdd: (c: BoardCourse) => void; onChange: () => void; /** 단위가 하나인 학생: 넓은 카드(안을 두 열로) */ wide?: WideActions; /** 접힌 줄을 펼친 안(D-016 P-5): 카드 면·제목 줄·휴대폰 접기 없이 내용만 */ bare?: boolean }) {
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  // 휴대폰(K-5): 처음에는 접힌 요약만. PC(768px 이상)는 늘 펼쳐 둔다(md:block)
  const [expanded, setExpanded] = useState(false);
  const [allCourses, setAllCourses] = useState(false);
  const panelId = useId();
  const optionsId = useId();
  const bodyId = useId();
  const open = card.requiredLeft.find((c) => c.code === openCode) ?? null;
  const hue = CATEGORY[card.hue];
  const hiddenCourses = Math.max(0, card.requiredLeft.length - FIRST_COURSES);
  const body = (
      <div id={bodyId} data-open={bare || expanded} className={bare || expanded ? '' : 'hidden md:block'}>
      <div className={wide ? 'lg:grid lg:grid-cols-2 lg:gap-x-8' : ''}>
      <div className="min-w-0">
      <ul className="mt-4 space-y-2">
        {card.bars.map((bar) => (
          <li key={bar.label} className="grid grid-cols-[4rem_1fr_auto] items-center gap-x-2">
            <span className="text-caption text-muted">{bar.label}</span>
            <SegBar earnedPercent={bar.earnedPercent} enrolledPercent={bar.enrolledPercent} plannedPercent={bar.plannedPercent} label={bar.aria} hue={card.hue} />
            <span className="flex items-center gap-1 text-caption tabular-nums" aria-hidden>
              <b className="min-w-14 text-right text-ink">{bar.text}</b>
              {bar.done ? <DoneMark id={`${card.id}:${bar.label}`} /> : <span className="inline-block h-4 w-4" />}
            </span>
            {/* 막대 끝 숫자 줄: 색만으로 구분하지 않게 글자로도(K-5) */}
            {bar.partsText && (
              <span className="col-start-2 col-end-4 text-small tabular-nums text-muted" aria-hidden>
                {bar.partsText}
              </span>
            )}
          </li>
        ))}
      </ul>

      {card.requiredLeft.length > 0 && (
        <div className="mt-4">
          <p className="text-caption font-bold text-muted">{card.requiredTitle}</p>
          {card.requiredHint && <p className="text-caption text-ink">{card.requiredHint}</p>}
          <ul className="mt-1 flex flex-wrap gap-2">
            {card.requiredLeft.map((c, i) => (
              <li key={c.code} className={`max-w-full ${i >= FIRST_COURSES && !allCourses ? 'hidden md:block' : ''}`}>
                <button
                  type="button"
                  aria-expanded={openCode === c.code}
                  aria-controls={panelId}
                  onClick={(e) => {
                    // 과목 칩 → 과목 자세히(D-013 L-2): 연 칩이 아래 상자로 이어지며 커진다. 닫을 때는 지금처럼 접힌다
                    if (openCode === c.code) setOpenCode(null);
                    else morphUpdate(e.currentTarget, `course-${panelId}`, () => setOpenCode(c.code));
                  }}
                  className={`hdh-press flex min-h-[44px] max-w-full flex-wrap items-center gap-x-2 rounded-box border px-4 py-1 text-left text-caption ${openCode === c.code ? `${hue.border} ${hue.bg}` : 'border-line bg-card'}`}
                >
                  <b className="text-chip text-ink md:text-body">{c.name}</b>
                  <span className="text-muted">{c.offered}</span>
                  {c.plannedLabel ? <Tag tone={c.enrolled ? 'info' : 'gray'}>{c.plannedLabel}</Tag> : c.nextTermOk && <Tag tone="success">{b.nextTermOk}</Tag>}
                  {c.offering && <Tag tone="warn">{c.offering.tag}</Tag>}
                </button>
              </li>
            ))}
            {hiddenCourses > 0 && !allCourses && (
              <li className="md:hidden">
                <Chip tone="action" onClick={() => setAllCourses(true)}>
                  {b.showMore(hiddenCourses)}
                  <Icon name="chevron-down" size={16} />
                </Chip>
              </li>
            )}
          </ul>
          <Collapse open={!!open} id={panelId}>
            <div data-morph={`course-${panelId}`} className="mt-2 rounded-box bg-tint2 p-2">
              {open && <CourseAction course={open} onAdd={onAdd} />}
            </div>
          </Collapse>
        </div>
      )}

      </div>
      <div className="min-w-0">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2">
        <p className="text-body font-bold text-ink">{card.electives.text}</p>
        {card.electives.options.length > 0 && <MoreChip open={showOptions} onToggle={() => setShowOptions((o) => !o)} controls={optionsId} label={card.electives.buttonText} />}
      </div>
      <Collapse open={showOptions} id={optionsId}>
        <ul className="mt-1 space-y-2">
          {card.electives.options.map((c) => (
            <li key={c.code} className="rounded-box bg-tint2 p-2">
              <CourseAction course={c} onAdd={onAdd} secondary />
            </li>
          ))}
        </ul>
      </Collapse>

      {card.uncoded && (
        <div className="mt-2 border-t border-line pt-2">
          <p className="flex items-start gap-2 text-caption text-ink">
            <Icon name="alert" size={16} className="mt-1 text-warn" />
            {card.uncoded.text}
          </p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {card.uncoded.names.map((name) => (
              <li key={name}>
                <Tag tone="gray">{name}</Tag>
              </li>
            ))}
          </ul>
        </div>
      )}

      {card.notices.map((n) => (
        <Notice key={n.text} notice={n} onChange={onChange} />
      ))}
      {wide && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Chip tone="action" onClick={wide.onMode}>
            <Icon name="swap" size={16} />
            {wide.modeText}
          </Chip>
          <Chip tone="action" onClick={wide.onRequirements}>
            {b.wide.requirements}
            <Icon name="chevron-right" size={16} />
          </Chip>
        </div>
      )}
      </div>
      </div>
      </div>
  );
  if (bare)
    return (
      <div>
        <SegBar earnedPercent={card.totalBar.earnedPercent} enrolledPercent={card.totalBar.enrolledPercent} plannedPercent={card.totalBar.plannedPercent} label={card.totalBar.aria} hue={card.hue} />
        {card.totalBar.partsText && <span className="mt-1 block text-small tabular-nums text-muted">{card.totalBar.partsText}</span>}
        {body}
      </div>
    );
  return (
    <Card hue={card.hue} className="h-full">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        {/* 트랙 이름(D-013 L-2): 졸업요건 화면의 같은 트랙 카드 제목으로 이어진다 */}
        <Morph name={`unit-${card.id}`}>
          <h3 className="min-w-0 text-card text-ink">
            <span className={CATEGORY[card.hue].text}>{card.label}</span> {card.unitName}
          </h3>
        </Morph>
        <p>
        <span className="sr-only">{card.totalText}</span>
          <span aria-hidden>
            <BigNumber size="title" value={<CountUp value={card.shownEarned} />} unit={b.creditsOf(card.required)} />
          </span>
        </p>
      </div>

      {/* 휴대폰 접힌 요약: 막대 한 줄 + 남은 것 한 줄. 누르면 펼친다 */}
      <button type="button" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded((o) => !o)} className="hdh-press mt-2 block w-full text-left md:hidden">
        <SegBar earnedPercent={card.totalBar.earnedPercent} enrolledPercent={card.totalBar.enrolledPercent} plannedPercent={card.totalBar.plannedPercent} label={card.totalBar.aria} hue={card.hue} />
        {card.totalBar.partsText && <span className="mt-1 block text-small tabular-nums text-muted">{card.totalBar.partsText}</span>}
        <span className="mt-1 flex min-h-[44px] items-center justify-between gap-2">
          <span className="text-caption font-semibold text-ink">{card.collapsedText}</span>
          <span className="flex flex-none items-center gap-1 text-chip font-bold text-blue">
            {expanded ? ko.ui.less : ko.ui.more}
            <Icon name="chevron-down" size={16} className="hdh-chevron" />
          </span>
        </span>
      </button>

      {body}
    </Card>
  );
}

/** 과목 한 줄과 "로드맵에 넣기". 이미 계획했으면 계획한 학기, 넣을 자리가 없으면 그 까닭을 보여 준다 */
/**
 * 다 채운 요건의 배지(D-014): 체크 + "채움" 글자. 이 학생이 이 요건을 처음 다 채운 것으로 보이면 한 번 뒤집히며 나타나고 옅은 빛이 지나간다.
 * 학생·단위·이수구분마다 한 번만(브라우저 저장소에 기억)
 */
function DoneMark({ id }: { id: string }) {
  const { studentId } = useApp();
  const flip = useFirstTime(`req-done:${studentId}:${id}`, true);
  return (
    <FlipBadge flip={flip}>
      <span className="inline-flex items-center gap-1 rounded-chip bg-success-bg px-1 text-small font-bold text-success">
        <DrawCheck size={16} />
        {ko.ui.filled}
      </span>
    </FlipBadge>
  );
}

function CourseAction({ course, onAdd, secondary = false }: { course: BoardCourse; onAdd: (c: BoardCourse) => void; secondary?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="min-w-0 text-body text-ink">
        <b>{course.name}</b>
        <span className="block text-caption text-muted">{course.meta}</span>
        {course.offering && <span className="block text-caption text-warn">{course.offering.text}</span>}
        {course.details.map((d) => (
          <span key={d} className="block text-caption text-muted">
            {d}
          </span>
        ))}
        {secondary && (
          <span className="mt-1 block">
            <StyleChips code={course.code} />
          </span>
        )}
      </p>
      {course.addTo ? (
        <Button size="sm" kind={secondary ? 'secondary' : 'primary'} icon="plus" onClick={() => onAdd(course)}>
          {course.addTo.label}
        </Button>
      ) : (
        <Tag tone="gray">{course.plannedLabel ?? b.noTerm}</Tag>
      )}
      {!secondary && (
        <div className="w-full">
          <CourseStyleSection code={course.code} />
        </div>
      )}
    </div>
  );
}

function Notice({ notice, onChange }: { notice: BoardNotice; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="mt-2 border-t border-line pt-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="flex min-w-0 flex-1 basis-48 items-start gap-2 text-caption text-ink">
          <Icon name={notice.kind === 'check' ? 'alert' : 'info'} size={16} className={notice.kind === 'check' ? 'mt-1 text-warn' : 'mt-1 text-info'} />
          {notice.text}
        </p>
        <MoreChip open={open} onToggle={() => setOpen((o) => !o)} controls={id} />
      </div>
      <Collapse open={open} id={id} className="space-y-1 text-caption text-muted">
        {notice.detail.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {notice.toChange && (
          <Chip tone="action" onClick={onChange}>
            {b.notice.toChange}
            <Icon name="chevron-right" size={16} />
          </Chip>
        )}
      </Collapse>
    </div>
  );
}

/** 진로 로드맵 위쪽의 작은 요약: 트랙별 막대 하나. 누르면 이수 현황으로 간다 */
export function BoardMini({ roadmap }: { roadmap: Roadmap }) {
  const { student, go } = useApp();
  const board = useMemo(() => buildCreditsBoard(student, roadmap, cur, 'now', undefined, inSessionToday()), [student, roadmap]);
  return (
    <button type="button" onClick={() => go('status')} className="hdh-lift hdh-card mb-8 block w-full rounded-card border border-edge bg-raised p-4 text-left">
      <span className="flex items-center justify-between gap-2">
        <span className="text-section text-deep">{b.title}</span>
        <span className="flex items-center gap-1 text-caption font-bold text-blue">
          {b.miniOpen}
          <Icon name="chevron-right" size={16} />
        </span>
      </span>
      <span className="mt-2 grid gap-x-6 gap-y-2 lg:grid-cols-2">
        {board.mini.map((m) => (
          <span key={m.id} className="grid grid-cols-[1fr_auto] items-center gap-x-2">
            <span className="col-span-2 flex items-baseline justify-between gap-2 text-caption">
              <span className="min-w-0 truncate text-ink">
                <HueDot hue={m.hue} />
                <b className={CATEGORY[m.hue].text}>{m.label}</b> {m.unitName}
              </span>
              <b className="flex-none tabular-nums text-ink">{m.text}</b>
            </span>
            <span className="col-span-2">
              <SegBar earnedPercent={m.earnedPercent} enrolledPercent={m.enrolledPercent} plannedPercent={m.plannedPercent} label={m.aria} hue={m.hue} />
            </span>
          </span>
        ))}
      </span>
    </button>
  );
}

/** 트랙 색 점(이름 앞). 색만으로 뜻을 전하지 않도록 늘 이름과 함께 쓴다 */
export function HueDot({ hue }: { hue: CategoryHue }) {
  return <span aria-hidden className={`mr-1 inline-block h-2 w-2 rounded-full align-middle ${CATEGORY[hue].solid}`} />;
}
