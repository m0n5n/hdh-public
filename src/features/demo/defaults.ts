// 체험 상태의 기본값(AF-1). 'use client'가 아닌 파일이라 서버 코드(./siteBasis.server.ts)도 값 그대로 가져온다.
import type { DemoStudentId } from '@/lib/school/demo';

/** 로그인 전 체험 상태의 기본 학생(머리·바닥의 기준 학번은 이 학생 값, ./siteBasis.server.ts) */
export const DEFAULT_STUDENT: DemoStudentId = 'kim';
