'use client';

// 로드맵 아래 고정 버튼 두 개(AK-2): 이미지로 저장 · 주소로 공유.
// 새 기능을 만들지 않고 이미 있는 것을 쓴다: 그림은 로드맵 한 장(RM-3 onePage → savePng), 주소는 상담 카드 공유 링크(H-1, 로드맵 범위만 · 7일).
// 그림과 주소에는 이름 · 학번 · 평점이 들어가지 않는다(onePage · makeSnapshot이 담지 않는다). 만든 링크는 상담 카드의 공유 목록에서 끌 수 있다.
import { Icon } from '@/components/icons';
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

export function RoadmapShareBar() {
  const { student, studentId, representative, log, showToast, me } = useApp();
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
  return (
    <div className="no-print float-bottom sticky z-30 mt-6 flex justify-center" data-roadmap-share>
      <div className="flex gap-2 rounded-pill bg-card/95 p-2 shadow-e3 backdrop-blur">
        <button type="button" onClick={saveImage} data-share-image className="hdh-press inline-flex min-h-[44px] items-center gap-2 rounded-pill bg-blue px-4 text-body font-bold text-on-blue">
          <Icon name="download" size={16} /> {t.image}
        </button>
        <button type="button" onClick={shareUrl} data-share-url className="hdh-press inline-flex min-h-[44px] items-center gap-2 rounded-pill border border-line bg-card px-4 text-body font-bold text-deep">
          <Icon name="external" size={16} /> {t.url}
        </button>
      </div>
      <p className="sr-only">{t.privacy}</p>
    </div>
  );
}
