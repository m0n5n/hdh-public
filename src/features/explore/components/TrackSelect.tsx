'use client';

// 전공 하나 고르기(단과대학별 목록). 트랙 조합과 운영 대시보드의 추천 로드맵이 같이 쓴다.
// 제1트랙 파랑, 제2트랙 호박색(AN 결정). 색만으로 나누지 않고 이름을 늘 함께 적는다.
import { CATEGORY } from '@/components/palette';
import { Dot, Select } from '@/components/ui';
import { ko } from '@/content/ko';
import type { PairUnit } from '@/lib/pairs';
import { groupByCollege, NONE } from '../pairs';

export const HUE = { primary: CATEGORY.blue, secondary: CATEGORY.amber } as const;

/** none: 맨 위의 "없음"(학과 학생의 제2전공 칸). check: 학과 옆에 확인할 것이 있다고 붙인다(다른 학과를 제2전공으로 고르는 칸만) */
export function TrackSelect({ label, value, units, off, hue, none, check, school, onChange }: { /** 이 학부의 전공을 맨 위에 묶는다 */ school?: string; label: string; value: string; units: readonly PairUnit[]; off: string; hue: keyof typeof HUE; none?: string; check?: boolean; onChange: (id: string) => void }) {
  return (
    <label className="block min-w-0">
      <span className="flex items-center gap-2 text-caption font-bold text-deep">
        <Dot className={HUE[hue].solid} />
        {label}
      </span>
      <Select label={label} value={value} onChange={onChange} className="mt-1 w-full font-bold">
        {none && <option value={NONE}>{none}</option>}
        {groupByCollege(units, school).map((g) => (
          <optgroup key={`${g.college}-${g.units[0].id}`} label={g.college}>
            {g.units
              .filter((u) => u.id !== off)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {check && u.needsCheck ? `${u.name} (${ko.pairs.needsCheck})` : u.name}
                </option>
              ))}
          </optgroup>
        ))}
      </Select>
    </label>
  );
}
