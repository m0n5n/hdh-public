// 체험 학생의 학년 표시. 화면(appContext)과 빌드 때 세는 첫 장면(landing/hero.server.ts)이 함께 쓴다(React를 가져오지 않는다)
import type { DemoStudentId } from '@/lib/school';

export const GRADE_LABEL: Record<DemoStudentId, string> = { kim: '3학년', park: '2학년', lee: '1학년', han: '3학년', choi: '3학년', song: '3학년', oh: '3학년', lim: '3학년' };
