// 수업 스타일 자료(src/data/curriculum/course-style.json)를 읽어 검사한다. 자료가 커서(gzip 약 110KB) 계산(style.ts)과 나눴다:
// 이 파일을 가져오는 화면만 자료를 받는다. lib의 계산은 자료를 인자(styles)로 받는다.
import styleJson from '../../data/curriculum/course-style.json';
import { parseCourseStyles, type CourseStyles } from './style';

let cached: CourseStyles | null = null;
export function loadCourseStyles(): CourseStyles {
  cached ??= parseCourseStyles(styleJson);
  return cached;
}
