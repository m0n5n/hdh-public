'use client';

// 설정(/settings, M-2): 예전 더보기 맨 아래에 있던 움직임 줄이기·진동, 내 정보 다시 입력, 체험 데이터 처음으로.
import { isRetired } from '@/features/demo/screens';
import { ko } from '@/content/ko';
import { useApp } from '@/features/demo/appContext';
import { Card, PageTitle, SectionTitle, Switch } from '@/components/ui';
import { Icon } from '@/components/icons';
import { useMotionPreference } from '@/components/motion';
import { useHapticsPreference } from '@/components/haptics';
import { InstallRow } from '@/features/app/install';

/** "움직임 줄이기" 켜고 끄기(D-011). 브라우저 저장소에 두고, 저장이 막혀도 이번 화면에서는 적용된다 */
function MotionToggle() {
  const { reduced, os, setSetting } = useMotionPreference();
  return <Switch checked={reduced} disabled={os} onChange={setSetting} label={ko.ui.motion} state={os ? ko.ui.motionOs : reduced ? ko.ui.motionOn : ko.ui.motionOff} />;
}

/** "누를 때 진동"(D-013, 기본 켬). 진동을 지원하지 않는 기기이거나 움직임 줄이기를 켜면 꺼진 채로 둔다 */
function HapticsToggle() {
  const { on, supported, blocked, setOn } = useHapticsPreference();
  const state = !supported ? ko.ui.hapticsUnsupported : blocked ? ko.ui.hapticsBlocked : on ? ko.ui.motionOn : ko.ui.motionOff;
  return <Switch checked={on && supported && !blocked} disabled={!supported || blocked} onChange={setOn} label={ko.ui.haptics} icon="star" state={state} />;
}

function ActionRow({ icon, title, sub, onClick }: { icon: 'swap' | 'download' | 'info' | 'news'; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="hdh-press flex min-h-[48px] w-full items-center gap-2 rounded-box px-2 py-1 text-left hover:bg-tint2">
      <Icon name={icon} className="flex-none text-blue" />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-deep">{title}</span>
        <span className="block text-caption text-muted">{sub}</span>
      </span>
      <Icon name="chevron-right" size={16} className="text-blue" />
    </button>
  );
}

export function Settings() {
  const { go, resetDemo } = useApp();
  const s = ko.settings;
  const f = ko.hub.features;
  return (
    <div className="lg:max-w-[640px]">
      <PageTitle title={s.title} sub={s.sub} />
      <Card className="mb-4">
        <SectionTitle className="mb-1">{s.display}</SectionTitle>
        <MotionToggle />
        <HapticsToggle />
        {/* AC-1: 홈 화면에 추가는 떠 있는 상자 대신 여기와 홈 맨 아래 한 줄에만 */}
        <InstallRow />
      </Card>
      <Card>
        <SectionTitle className="mb-1">{s.mine}</SectionTitle>
        {/* 내 정보 다시 입력(M-1): 온보딩으로 간다. 끝까지 마치면 저장한 내 정보를 바꾼다(지우기는 온보딩 화면 위쪽) */}
        <ActionRow icon="swap" title={ko.entry.reenter} sub={ko.entry.reenterSub} onClick={() => go('input')} />
        <ActionRow icon="download" title={s.reset} sub={s.resetSub} onClick={resetDemo} />
      </Card>
      {/* 내 데이터·개인정보·업데이트 노트(M-6) */}
      <Card className="mt-4">
        <SectionTitle className="mb-1">{s.data}</SectionTitle>
        <ActionRow icon="download" title={f.myData.name} sub={f.myData.desc} onClick={() => go('my-data')} />
        <ActionRow icon="info" title={f.privacy.name} sub={f.privacy.desc} onClick={() => go('privacy')} />
        {!isRetired('changes') && <ActionRow icon="news" title={f.changes.name} sub={f.changes.desc} onClick={() => go('changes')} />}
      </Card>
    </div>
  );
}
