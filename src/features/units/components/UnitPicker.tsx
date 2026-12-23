'use client';

// 단위 고르기: 이름 찾기 + 단과대학·학부별로 묶은 목록. 아직 지원하지 않는 트랙·학과(UnsupportedUnits)는 고르기와 떨어뜨려 화면이 따로 그린다(AL-1).
// 묶음과 문장은 features/units/viewModel이 만든다.
import { useId, useState } from 'react';
import type { UnitChoice } from '@/lib/curriculum/directory';
import { buildUnitPicker } from '@/features/units/viewModel';
import { directory } from '@/features/demo/data';
import { FIELD, MoreChip, Select } from '@/components/ui';
import { Icon } from '@/components/icons';
import { ko } from '@/content/ko';

export function UnitPicker({
  label,
  value,
  onChange,
  choices,
  emptyOption,
  placeholder = ko.units.searchPlaceholder,
  className = '',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  choices: UnitChoice[];
  /** 맨 위에 둘 빈 선택지(예: "모든 전공", "더하지 않음") */
  emptyOption?: string;
  /** 이름 찾기 칸의 예시 글자(마이크로디그리 고르기는 ko.units.mdSearchPlaceholder) */
  placeholder?: string;
  className?: string;
}) {
  const [query, setQuery] = useState('');
  const vm = buildUnitPicker(directory, choices, query, value ? [value] : []);
  return (
    <div className={className}>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} aria-label={`${label} ${ko.units.search}`} className={`mt-1 w-full ${FIELD}`} />
      <Select label={label} value={value} onChange={onChange} className="mt-1 w-full">
        {emptyOption !== undefined && <option value="">{emptyOption}</option>}
        {vm.groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
      {vm.noMatch && <p className="mt-1 text-caption text-muted">{vm.noMatch}</p>}
      {vm.selectedNotice && (
        <p className="mt-1 text-caption text-muted">
          {ko.units.noticeTitle}: {vm.selectedNotice}
        </p>
      )}
    </div>
  );
}

/** 과목코드가 없어 아직 고를 수 없는 트랙·학과. 기본은 접어 둔다 */
export function UnsupportedUnits({ query = '' }: { query?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const vm = buildUnitPicker(directory, [], query);
  if (vm.unsupported.length === 0) return null;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption text-muted">{ko.units.unsupportedTitle}</p>
        <MoreChip open={open} onToggle={() => setOpen((o) => !o)} controls={id} />
      </div>
      <div id={id} hidden={!open} className="mt-1 space-y-2 text-caption">
        <p className="text-muted">{ko.units.unsupportedSub(vm.unsupportedCount)}</p>
        {vm.unsupported.map((g) => (
          <div key={g.college}>
            <p className="font-bold text-ink">{g.college}</p>
            <ul className="space-y-1">
              {g.items.map((u) => (
                <li key={u.url} className="flex flex-wrap items-center gap-x-2">
                  <span className="text-ink">{u.name}</span>
                  <span className="text-muted">{u.reason}</span>
                  <a href={u.url} target="_blank" rel="noreferrer" className="text-blue underline">
                    {ko.units.schoolLink}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 고른 단위의 졸업 규칙을 학과에 확인하지 못했을 때: 무엇이 확인 전인지 + 어디에 물어볼지 한 줄(AL-1) */
export function GraduationCheckNote({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="mb-4 flex items-start gap-1 text-caption text-ink" data-graduation-check>
      <Icon name="alert" size={16} className="mt-1 flex-none text-warn" />
      {text}
    </p>
  );
}
