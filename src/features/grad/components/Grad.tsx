'use client';

// 대학원 갈까?(/grad): 내 전공과 이어지는 일반대학원 학과, 학석사연계과정 자격, 대학원 과목 칸, 계열별 학과 목록, 연구실 찾는 법.
// 값과 문장은 features/grad/viewModel.ts가 만든다. 교수 이름·연락처는 없고 교수소개는 학교 공식 페이지 링크로만 잇는다.
import { useMemo, useState } from 'react';
import { ko } from '@/content/ko';
import { PageHeader } from '@/components/page';
import { PageInfoPortal } from '@/components/pageInfo';
import { Button, Card, Chip, Lead, Mark, Note, SectionTitle, Tag, type Tone } from '@/components/ui';
import { SourceBadge } from '@/components/source';
import { datasetHref } from '@/features/sources/viewModel';
import { Icon } from '@/components/icons';
import { Basis } from '@/features/demo/Basis';
import { cur, useApp } from '@/features/demo/state';
import { buildGradViewModel, type DeptCard, type TrackRow } from '../viewModel';

const g = ko.grad;
const toneOf = (t: 'ok' | 'warn' | 'info'): Tone => (t === 'ok' ? 'success' : t === 'warn' ? 'warn' : 'info');
const iconOf = (t: 'ok' | 'warn' | 'info') => (t === 'ok' ? 'check' : t === 'warn' ? 'alert' : 'info') as 'check' | 'alert' | 'info';

function ExtLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue underline underline-offset-2">
      {children}
      <Icon name="external" size={16} />
    </a>
  );
}

function Dept({ d }: { d: DeptCard }) {
  return (
    <Card strong={d.mine}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-section text-deep">{d.name}</span>
        <Tag tone="gray">{d.field}</Tag>
        {d.mine && <Tag tone="strong">{g.mine}</Tag>}
        <SourceBadge kind="estimate" href={datasetHref('grad')} />
      </div>
      {d.noNear && <p className="mt-2 text-caption text-muted">{d.noNear}</p>}
      <ul className="mt-2 space-y-2">
        {d.units.map((u) => (
          <li key={u.unitId} className="border-t border-line-soft py-2">
            <p className="text-body font-semibold">
              {u.name}
              {u.mine && <span className="ml-2 text-caption text-blue">{ko.grad.myUnits}</span>}
            </p>
            {u.professors ? (
              <>
                <p className="text-caption tabular-nums text-muted">
                  {u.professors}
                  {u.ranks ? ` (${u.ranks})` : ''}
                  {u.labSites ? ` · ${u.labSites}` : ''}
                </p>
                {u.fields.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {u.fields.map((f) => (
                      <Tag key={f} tone="blue">
                        {f}
                      </Tag>
                    ))}
                  </div>
                )}
                {u.facultyPage && <ExtLink href={u.facultyPage}>{u.facultyLinkText}</ExtLink>}
              </>
            ) : (
              <p className="text-caption text-muted">{g.noFaculty}</p>
            )}
          </li>
        ))}
      </ul>
      {d.otherNear && <p className="mt-2 text-caption text-muted">{d.otherNear}</p>}
    </Card>
  );
}

function Track({ t }: { t: TrackRow }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-section text-deep">{t.name}</span>
        <Tag tone={toneOf(t.tone)} icon={iconOf(t.tone)}>
          {t.overallText}
        </Tag>
      </div>
      <p className="mt-1 text-caption text-muted">{t.mode}</p>
      <ul className="mt-2 space-y-1 text-body">
        <li>{t.applyText}</li>
        <li>
          <Mark tone={toneOf(t.gpaTone)} icon={iconOf(t.gpaTone)}>
            {t.gpaText}
          </Mark>
        </li>
        <li>
          <Mark tone={toneOf(t.finishTone)} icon={iconOf(t.finishTone)}>
            {t.finishText}
          </Mark>
          {t.finishReasons.length > 0 && <span className="block text-caption text-muted">{t.finishReasons.join(' · ')}</span>}
        </li>
      </ul>
      <p className="mt-2 text-caption text-muted">
        {t.applyRaw} · {t.facts}
      </p>
      <p className="text-caption text-muted">{t.enrollText}</p>
      {t.early && (
        <div className="mt-2 rounded-box border border-line p-2">
          <p className="text-caption font-bold text-deep">{t.early.title}</p>
          <ul className="mt-1 space-y-1">
            {t.early.lines.map((l) => (
              <li key={l.text}>
                <Mark tone={toneOf(l.tone)} icon={iconOf(l.tone)}>
                  {l.text}
                </Mark>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-caption text-muted">{t.early.note}</p>
        </div>
      )}
    </Card>
  );
}

export function Grad() {
  const { student, assessment, representative, go } = useApp();
  const [transfer, setTransfer] = useState(false);
  const [international, setInternational] = useState(false);
  const vm = useMemo(
    () => buildGradViewModel({ student, report: assessment.report, roadmap: representative, cur, transfer, international }),
    [student, assessment, representative, transfer, international],
  );
  const [field, setField] = useState<string>('');
  const shown = field ? vm.fields.filter((f) => f.field === field) : vm.fields;
  return (
    <div>
      {/* D-016 P-5: 결론 아래 설명·"HDH 추정" 안내 문단은 ⓘ → 기준·출처 시트 */}
      <PageHeader title={g.title} sub={g.sub} />
      <PageInfoPortal>
        <div className="space-y-2">
          {vm.lead.detail && <p>{vm.lead.detail}</p>}
          <p>{g.guessNote}</p>
        </div>
      </PageInfoPortal>
      <Lead tone={vm.lead.tone}>{vm.lead.text}</Lead>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-caption text-muted">{g.myUnits}</span>
        {vm.myUnits.map((u) => (
          <Tag key={u.unitId} tone={u.linked ? 'blue' : 'gray'}>
            {u.role} {u.name}
            {u.linked ? ` · ${g.chip}` : ''}
          </Tag>
        ))}
      </div>

      <section className="mb-6">
        <SectionTitle>{g.nearTitle}</SectionTitle>
        {vm.near.length === 0 ? (
          <Note tone="info">{g.nearEmpty}</Note>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {vm.near.map((d) => (
              <Dept key={d.id} d={d} />
            ))}
          </div>
        )}
      </section>

      <section className="mb-6">
        <SectionTitle>{g.combinedTitle}</SectionTitle>
        <p className="mb-2 text-caption text-muted">{g.combinedLead}</p>
        <div className="mb-2 flex flex-wrap gap-4">
          <label className="flex min-h-[44px] items-center gap-2 text-caption">
            <input type="checkbox" checked={transfer} onChange={(e) => setTransfer(e.target.checked)} />
            {g.toggles.transfer}
          </label>
          <label className="flex min-h-[44px] items-center gap-2 text-caption">
            <input type="checkbox" checked={international} onChange={(e) => setInternational(e.target.checked)} />
            {g.toggles.international}
          </label>
        </div>
        {vm.blockedText && (
          <div className="mb-2">
            <Note>{vm.blockedText}</Note>
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {vm.tracks.map((t) => (
            <Track key={t.id} t={t} />
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <p className="text-section text-deep">{g.commonTitle}</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-caption text-ink">
              <li>{vm.common.relatedOnly}</li>
              <li>{vm.common.excluded}</li>
              <li>{vm.common.apply}</li>
              <li>{vm.common.period}</li>
            </ul>
            <p className="mt-2 text-section text-deep">{g.benefitsTitle}</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-caption text-ink">
              {vm.common.benefits.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Card>
          <Card>
            <p className="text-section text-deep">{g.graduateTitle}</p>
            <p className="mt-1 text-body">
              {vm.graduate.done ? (
                <Mark tone="success" icon="check">
                  {vm.graduate.lead}
                </Mark>
              ) : (
                vm.graduate.lead
              )}
            </p>
            {vm.graduate.items.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {vm.graduate.items.map((i) => (
                  <Tag key={i} tone="gray">
                    {i}
                  </Tag>
                ))}
              </div>
            )}
            <p className="mt-2 text-caption text-muted">{vm.graduate.how}</p>
            <p className="mt-1 text-caption text-warn">{vm.graduate.note}</p>
            <div className="mt-2">
              <Button kind="secondary" onClick={() => go('roadmap')}>
                {ko.menu.roadmap}
              </Button>
            </div>
          </Card>
        </div>
      </section>

      <section className="mb-6">
        <SectionTitle>{g.labTitle}</SectionTitle>
        <Card>
          <ol className="list-decimal space-y-2 pl-4 text-body">
            {g.labSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="mt-2">
            <Button kind="secondary" onClick={() => go('consult-card')}>
              {g.labCard}
            </Button>
          </div>
        </Card>
      </section>

      <section className="mb-6">
        <SectionTitle>{g.listTitle}</SectionTitle>
        <p className="mb-2 text-caption text-muted">{g.listSub(vm.departmentCount)}</p>
        <div className="mb-2 flex flex-wrap gap-2">
          <Chip on={field === ''} onClick={() => setField('')}>
            {g.allFields}
          </Chip>
          {vm.fields.map((f) => (
            <Chip key={f.field} on={field === f.field} onClick={() => setField(f.field)}>
              {f.field}
            </Chip>
          ))}
        </div>
        {shown.map((f) => (
          <div key={f.field} className="mb-4">
            <p className="mb-2 text-body font-bold text-deep">{f.field}</p>
            <div className="grid gap-4 lg:grid-cols-2">
              {f.cards.map((d) => (
                <Dept key={d.id} d={d} />
              ))}
            </div>
          </div>
        ))}
        <Card>
          <p className="text-section text-deep">{g.specialTitle}</p>
          <p className="text-caption text-muted">{g.specialSub}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {vm.special.map((s) => (
              <Tag key={s} tone="gray">
                {s}
              </Tag>
            ))}
          </div>
        </Card>
      </section>

      <div className="flex flex-wrap gap-x-4">
        {vm.links.map((l) => (
          <ExtLink key={l.url} href={l.url}>
            {l.text}
          </ExtLink>
        ))}
      </div>
      <Basis>{vm.basis}</Basis>
    </div>
  );
}
