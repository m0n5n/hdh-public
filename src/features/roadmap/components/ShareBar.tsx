'use client';

// 한 장 지도의 "내보내기"(AL-2): 이미지 · 주소 · 포트폴리오 PDF 셋. 예전에는 화면 아래 고정 버튼 둘(AK-2)과 지도 위 내보내기가 따로 있었다.
// 새 기능을 만들지 않고 이미 있는 것을 쓴다: 그림은 로드맵 한 장(RM-3 onePage → savePng), 주소는 상담 카드 공유 링크(H-1, 로드맵 범위만 · 7일).
// 그림과 주소에는 이름 · 학번 · 평점이 들어가지 않는다(onePage · makeSnapshot이 담지 않는다). 만든 링크는 상담 카드의 공유 목록에서 끌 수 있다.
import { Icon, type IconName } from '@/components/icons';
import { Sheet, useSheetState } from '@/components/sheet';
import { ko } from '@/content/ko';
import { JOB_OF, cur } from '@/features/demo/data';
import { useApp } from '@/features/demo/appContext';
import { loadPackageData } from '@/features/career/usePackageData';
import { consultActions } from '@/features/consult/store';
import { useConsultCard } from '@/features/consult/useConsult';
import { nowMs, randomId } from '@/features/consult/time';
import { savePng } from '@/features/wrapped/components/Wrapped';
import { loadCertCatalog } from '@/lib/certifications';
import { encodeShare, makeSnapshot } from '@/lib/consult';
import { buildOnePage, onePageSvg } from '../onePage';
import { requestOnePage } from '../onePageRequest';

export function RoadmapExport() {
  const { student, studentId, representative, log, showToast, me, go } = useApp();
  const sheet = useSheetState();
  const { card } = useConsultCard();
  const t = ko.roadmapShare;
  const saveImage = async () => {
    // 그림에 넣을 자료는 누를 때 받는다(로드맵을 열 때는 받지 않는다). 받지 못하면 저장 실패와 같은 안내
    let ok = false;
    try {
      const data = await loadPackageData();
      const page = buildOnePage({ student, roadmap: representative, cur, certNames: loadCertCatalog().certifications.map((c) => c.name), data, fallbackJobId: JOB_OF[studentId] ?? (studentId === 'me' ? me?.goals.jobId : undefined) });
      const { svg, width, height } = onePageSvg(page.map, page.text);
      ok = await savePng(svg, width, height, `${ko.roadmapSheet.fileName}.png`);
    } catch {
      ok = false;
    }
    log('roadmap_share_image');
    showToast(ok ? ko.roadmapSheet.imageDone : ko.roadmapSheet.imageFail);
  };
  const shareUrl = async () => {
    const id = randomId();
    const snap = makeSnapshot(card, { id, now: nowMs(), days: 7, scopes: ['roadmap'], questions: [] });
    const url = `${window.location.origin}/consult/view#${await encodeShare(snap)}`;
    consultActions.addShare(studentId, { id, createdAt: snap.createdAt, expiresAt: snap.expiresAt, scopes: snap.scopes, revoked: false, url });
    log('roadmap_share_link');
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: t.shareTitle, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast(t.copied);
    } catch {
      // 공유 창을 닫았거나 복사가 막힌 브라우저: 링크는 상담 카드의 공유 목록에 남아 있다
      showToast(t.copyFail);
    }
  };
  const row = (id: string, icon: IconName, title: string, sub: string, run: () => void) => (
    <li>
      <button type="button" onClick={run} data-export={id} className="hdh-press flex min-h-[56px] w-full items-center gap-3 rounded-box px-2 py-2 text-left hover:bg-tint2">
        <Icon name={icon} size={20} className="flex-none text-blue" />
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-ink">{title}</span>
          <span className="block text-caption text-muted">{sub}</span>
        </span>
      </button>
    </li>
  );
  return (
    <>
      <button type="button" data-map-export aria-haspopup="dialog" aria-expanded={sheet.open} onClick={sheet.show} className="hdh-press no-print ml-auto inline-flex min-h-[44px] items-center gap-1 text-caption font-bold text-blue">
        <Icon name="download" size={16} />
        {t.title}
      </button>
      <Sheet open={sheet.open} onClose={sheet.close} title={t.title} closeLabel={ko.roadmapSimple.close}>
        <div className="p-4">
          <ul>
            {/* 주소 공유 창은 누른 바로 그때만 열리므로(브라우저 규칙) 시트를 닫기 전에 부른다 */}
            {row('image', 'download', t.image, t.imageSub, () => void saveImage().then(sheet.close))}
            {row('url', 'external', t.url, t.urlSub, () => void shareUrl().then(sheet.close))}
            {row('pdf', 'portfolio', t.pdf, t.pdfSub, () =>
              sheet.closeThen(() => {
                requestOnePage();
                go('portfolio');
              }),
            )}
          </ul>
          <p className="mt-3 px-2 text-caption text-muted">{t.privacy}</p>
        </div>
      </Sheet>
    </>
  );
}
