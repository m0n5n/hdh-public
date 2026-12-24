// 첫 화면 오른쪽 카드의 표(AN-4)를 빌드 때 만든다. src/app/page.tsx(서버 컴포넌트)만 가져온다.
// 오늘 날짜를 읽지 않는다: 규칙 자료를 확인한 해의 신입생으로 센다(그 뒤 입학연도도 같은 판을 써서 값이 같다, tests/landing-pairs.test.ts).
import { cur, directory } from '@/features/demo/data';
import { buildPairView, FIRST_PAIR, type PlaceOf } from '@/features/explore/pairs';
import { freshmanYear } from '@/features/entry/viewModel';
import { loadTrackCareers } from '@/lib/career/trackCareers';
import { pairUnits } from '@/lib/pairs';
import { PEEK_COURSES, type PairTable } from './pairs';

const careers = loadTrackCareers();
const placeOf: PlaceOf = (id) => directory.byUnit.get(id);

let made: PairTable | null = null;

export function pairTable(): PairTable {
  if (made) return made;
  const units = pairUnits(cur, careers, (id) => placeOf(id)?.college ?? null).filter((u) => !u.needsCheck);
  const careerNames: string[] = [];
  const courses: string[] = [];
  const index = (list: string[], v: string) => {
    const at = list.indexOf(v);
    return at >= 0 ? at : list.push(v) - 1;
  };
  const rows = units.map((a) =>
    units.map((b) => {
      if (a.id === b.id) return null;
      const v = buildPairView({ cur, careers, a, b, admissionYear: freshmanYear(cur.updatedAt), career: null, placeOf, mine: null });
      // 책자의 조합이면 책자의 진로 분야, 아니면 두 트랙의 진로를 하나씩. 지어내지 않는다
      const job = v.fields[0]?.text ?? (v.shared[0] || [...new Set(v.groups.flatMap((g) => g.jobs.slice(0, 1)))].join(', ') || v.groups.find((g) => g.places)?.places || '');
      const first = v.plan.required.slice(0, PEEK_COURSES);
      return [index(careerNames, job), v.inBook ? 1 : 0, ...first.flatMap((r) => [index(courses, cur.catalog.get(r.code)?.name ?? r.code), r.slot === 'primary' ? 0 : 1, r.term])];
    }),
  );
  made = { tracks: units.map(({ id, name, college }) => ({ id, name, college })), careers: careerNames, courses, rows, first: FIRST_PAIR, count: (units.length * (units.length - 1)) / 2 };
  return made;
}
