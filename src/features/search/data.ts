// 통합 검색의 색인 데이터(M-4). 검색창을 처음 열 때만 import()로 불러온다(첫 화면 무게를 늘리지 않는다).
import catalog from '../../data/curriculum/catalog.json';
import programs from '../../data/extracurricular/programs.json';
import operated from '../../data/extracurricular/operated.json';
import certs from '../../data/certifications/certifications.json';
import linked from '../../data/curriculum/linked-majors.json';
import { GLOSSARY } from '../glossary/viewModel';
import { linkedDocs } from '../linked/search';
import { certDocs, courseDocs, glossaryDocs, programDocs, type RawCert, type RawCourse, type RawProgram } from './viewModel';
import type { SearchDoc } from '../../lib/search';

export function dataDocs(): SearchDoc[] {
  return [
    ...glossaryDocs(GLOSSARY),
    ...courseDocs(catalog.courses as RawCourse[]),
    ...programDocs(programs.programs as RawProgram[], operated.items as RawProgram[]),
    ...certDocs(certs.certifications as RawCert[]),
    ...linkedDocs(linked),
  ];
}
