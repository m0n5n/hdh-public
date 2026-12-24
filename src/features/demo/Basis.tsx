'use client';

// 모든 결과의 근거(CLAUDE.md 원칙 4): 적용한 학번의 졸업요건, 과목표의 출처(학교 홈페이지 현재 교육과정, 적용 학번 확인 전), 규칙 갱신일, 가상 학생 데이터.
// D-016(P-2): 화면 맨 아래 문단 대신 화면 머리 ⓘ → 기준·출처 시트 안에 그린다(components/pageInfo). 체험 틀 밖이면 제자리에.
// 시트 맨 위의 공통 줄(학번 기준·갱신일·자료 출처 링크)은 체험 틀(Shell)가 PageInfoHost의 head로 그린다.
import type { ReactNode } from 'react';
import { ko } from '@/content/ko';
import { PageInfoPortal } from '@/components/pageInfo';
import { useApp } from './state';
import { useSiteBasis } from './siteBasis';

export function Basis({ children }: { children?: ReactNode }) {
  const { assessment } = useApp();
  const [y, m, d] = useSiteBasis().updatedAt.split('-').map(Number);
  // 학번에 맞는 과목표 판이 없어 가까운 판으로 계산했으면 그 사실을 먼저 밝힌다(lib/curriculum/load.ts VersionNote)
  const used = [...new Set(assessment.report.versionNotes.map((n) => n.usedYear))];
  return (
    <PageInfoPortal>
      <div className="space-y-2" data-basis>
        {used.map((u) => (
          <p key={u} className="font-semibold text-warn">
            {ko.versionNote(assessment.report.admissionYear, u)}
          </p>
        ))}
        {children && <p>{children}</p>}
        <p className="text-muted">{ko.basis(Math.min(assessment.report.admissionYear, y), y, m, d)}</p>
      </div>
    </PageInfoPortal>
  );
}
