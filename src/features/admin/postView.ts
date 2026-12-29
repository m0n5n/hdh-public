// 추천 로드맵 올리기(D-059)의 값: 만든 4년 계획을 점검하고, 학생 화면에 보일 공개 로드맵 모양으로 바꾼다. 개인 정보(이름 · 학번 · 성적)는 처음부터 없다.
import { adminText } from '../../content/admin';
import { bookKeywords } from '../../lib/career';
import type { Curriculum } from '../../lib/curriculum/load';
import type { Student } from '../../lib/curriculum/schema';
import { checkRoadmap, type Roadmap, type SharedRoadmap } from '../../lib/roadmap';
import { SharedRoadmapSchema } from '../../lib/roadmap/schema';

const t = adminText.roadmaps;

export interface PostDraft {
  student: Student;
  roadmap: Roadmap;
  career: string | null;
  /** 졸업요건을 모두 채우는 계획만 올릴 수 있다 */
  ok: boolean;
  text: string;
}

export function draftOf(student: Student, roadmap: Roadmap, career: string | null, cur: Curriculum): PostDraft {
  const { complete, graduationTerm } = checkRoadmap(student, roadmap, cur);
  return { student, roadmap, career, ok: complete, text: complete ? t.ok(graduationTerm) : t.notOk };
}

export function sharedOf(draft: PostDraft, id: string, title: string): SharedRoadmap {
  const { roadmap: r, career } = draft;
  return SharedRoadmapSchema.parse({
    id,
    title: title.trim().slice(0, 60),
    ...(career ? { targetJob: career } : {}),
    ...(r.goalJobId ? { goalJobId: r.goalJobId } : {}),
    program: r.program,
    slots: r.slots,
    additions: r.additions,
    terms: r.terms,
    afterGraduation: [],
    origin: { type: 'recommended', label: t.center },
    stats: { views: 0, imports: 0, mentoring: false },
    keywords: career ? bookKeywords(career).slice(0, 6) : [],
  });
}
