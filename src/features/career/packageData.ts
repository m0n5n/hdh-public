// 목표 준비(진로 패키지)를 고를 때 쓰는 학교 자료 한 묶음: 과목표 · 자격증 · 비교과 · 운영 기록 · 수업 스타일 · 대학원.
// 운영 기록과 수업 스타일이 커서(gzip 약 180KB), 첫 화면에 바로 필요하지 않은 곳은 ./usePackageData.ts로 나중에 받는다.
import { cur } from '@/features/demo/data';
import type { PackageData } from '@/lib/career';
import { loadPageCareers } from '@/lib/career/pageCareers';
import { loadTrackCareers } from '@/lib/career/trackCareers';
import { loadCertCatalog } from '@/lib/certifications';
import { loadCourseStyles } from '@/lib/curriculum/style-data';
import { loadExCatalog } from '@/lib/extracurricular';
import { loadOperated } from '@/lib/extracurricular/operated-data';
import { gradData } from '@/lib/grad';

let data: PackageData | null = null;
export const packageData = (): PackageData =>
  (data ??= { cur, certs: loadCertCatalog(), ex: loadExCatalog(), operated: loadOperated(), styles: loadCourseStyles(), grad: gradData(), careers: loadTrackCareers(), pageCareers: loadPageCareers() });
