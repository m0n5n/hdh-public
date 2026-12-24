# HDH (Hansung Direction Helper)

**한성대 학생이 성적표를 한 번 붙여 넣으면, 졸업까지 남은 것과 지금 할 일을 계산해 알려 주는 웹앱이에요.**

- 배포 주소: https://hdh-red.vercel.app
- **체험 학생은 모두 가상 인물이에요.** 성적·이름은 지어낸 값이고, 실제 학생 기록은 저장소에 없어요(`docs/public-readiness.md`).
- 쓴 학교 공개 자료: 한성대학교 홈페이지의 교육과정소개·학사 안내 페이지, 교양 교과목 표, 강의시간표 조회, 비교과 프로그램 목록(HS포털)과 게시판 공지. 범위와 주소는 [data-sources/README.md](data-sources/README.md) (예: https://www.hansung.ac.kr/hansung/6215/subview.do, https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui.jsp, https://hsportal.hansung.ac.kr/ko/program/all). 결과는 참고용이며 최종 확인은 학교 학사 안내로 해요.
- 팀: HDH · 출품: 「HSU 진로로드맵 e-Advisor 웹앱 개발 공모전」
- 주소 끝에 `#song`·`#kim`·`#park`을 붙이면 그 체험 학생으로 바로 열리고, `/?tour=1`은 3분 시연 투어예요.
- **센터 요구 → 화면 → 시험 표: [docs/requirements-map.md](docs/requirements-map.md)** (지금 되는 것과 체험까지만 되는 것을 나눠 적었어요)
- 3분 시연 흐름: [docs/scenarios.md "심사 시연 순서"](docs/scenarios.md) · 발표 한 쪽 요약: [docs/pitch.md](docs/pitch.md) · 심사 전 전체 점검표: [docs/judging-checklist.md](docs/judging-checklist.md)

## 3단계 사용법

화면은 실제 앱을 가상 체험 학생으로 찍은 것이다(`scripts/how-to-shots.mts`, 앱 안 사용법 `/how-to-use`와 같은 그림).

| ① 목표(직무) 고르기 | ② 내 상태 넣기 | ③ 로드맵에 과목 넣기 · 시간표 |
|---|---|---|
| ![목표 고르기](public/how-to-use/step-1.jpg) | ![내 상태 넣기](public/how-to-use/step-2.jpg) | ![로드맵](public/how-to-use/step-3.jpg) |
| 되고 싶은 직무를 고르면 맞는 과목 · 자격증 · 비교과를 골라 둬요 | 성적표를 붙여 넣거나(이름 · 학번은 버림) 1학년이면 학년 · 학부 · 관심 진로만 골라요 | 학기 칸에 과목을 넣으면 홈 맨 위 졸업 시기가 다시 계산되고, 다음 학기는 시간표로 짜 봐요 |

## 핵심 기능 5개

화면은 모두 실제 앱에서 가상 체험 학생 송바름(#song)으로 찍었다(PC 1440, `design/screens/intro/`, 2026-12-04).

| 기능 | 이럴 때 | 화면 |
|---|---|---|
| ① 내 졸업 계획 3문장 | "언제 졸업해요? 뭐가 남았어요? 지금 뭐 해요?"를 홈 맨 위에서 바로. 숫자는 모두 계산 모듈 결과 | ![홈 3문장](design/screens/intro/intro-song-home-1440.png) |
| ② 남은 학기 과목 자동 배치 | 개설 학기·전공필수·학기 학점 한도를 지켜 4학년 과목을 채우고, 학기 학점과 계절학기 조건을 바꿔요 | ![자동 배치](design/screens/intro/intro-song-roadmap-1440.png) |
| ③ 졸업요건 한눈에 | 트랙·교양·일반선택·평점·비교과를 이수/기준·남음으로 | ![이수 현황](design/screens/intro/intro-song-status-1440.png) |
| ④ 트랙 바꾸면? | 신청 조건, 일반선택으로 바뀌는 학점, 졸업 시기를 신청 전에 | ![트랙 바꾸면](design/screens/intro/intro-song-change-1440.png) |
| ⑤ 놓치면 1년 밀리는 과목·상담 준비 카드 | 한 학기에만 열리는 과목과 마감을 미리 알리고, 교수님께 보여 줄 카드 한 장(QR·인쇄) | ![졸업 내비](design/screens/intro/intro-song-navigate-1440.png) ![상담 카드](design/screens/intro/intro-song-consult-card-1440.png) |

로그인 전 첫 화면: [PC](design/screens/intro/intro-none-home-1440.png) · [휴대폰](design/screens/intro/intro-none-home-375.png), 휴대폰 홈: [#song](design/screens/intro/intro-song-home-375.png). 기능은 모두 31개다(`src/features/landing/features.ts` featureCount. AN-4에서 여덟 개를 내렸다, `docs/feature-audit.md`. 사용법 "더 있어요"는 묶음마다 대표 2개만 보인다). 메뉴에는 그 가운데 14개 화면만 두고(전체 메뉴에 보이는 화면 20개), 같은 질문에 답하던 화면은 탭으로 합쳤다(`docs/feature-audit.md`, V-2).

## 기술 요약

- **계산은 브라우저 안에서**: 졸업요건·졸업 시기·자동 배치·트랙 변경은 규칙 데이터(`src/data/curriculum`, 교과목 2,155개·교육과정 단위 파일 100개)와 계산 모듈(`src/lib/engine`, `src/lib/roadmap`, `src/lib/change`)이 한다. 같은 입력이면 같은 결과(날짜는 인자로 받음)이고, 생성형 AI는 숫자를 만들지 않는다. 체험 입력은 브라우저 저장소에만 둔다.
- **테스트**: 계산·데이터·화면 값 1,950여 개(vitest, 90개 파일, `npm test`, 2026-12-01. 정확한 수는 PR마다 바뀌므로 빌드 때 실제로 돌려 센 값이 첫 화면 "숫자로 보면"에 나온다: `docs/measure/numbers.md`) + 끝-끝 166개(Playwright PC 1440·휴대폰 375, axe 접근성 포함, `npm run e2e`) + 심사 전 전체 점검(`npm run judging`, 모든 화면·탭 45곳 × 체험 학생, 2026-11-30 문제 0). GitHub Actions가 타입 검사·코드 규칙·테스트·빌드·끝-끝 테스트를 돈다.
- **학교 연동 준비**: 학교 데이터가 들어올 연결 자리(`src/lib/school`: 체험 학생·더미 60명·학교 API 세 구현이 같은 읽기 전용 인터페이스), 학교에 요청할 API 명세([docs/api](docs/api/README.md), 6개 주소, 읽기 전용·본인 것만), 오라클로 옮길 때의 대응과 DDL 초안([docs/db/oracle](docs/db/oracle/README.md)). 채택되면 학교 API 주소만 꽂으면 된다.
- **앱처럼**: 홈 화면에 추가, 오프라인에서 마지막 화면, 새 버전은 다음 화면 이동 때 자동 반영(`src/features/app/update.ts`).
- Next.js 16(App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS v4 · zod · Supabase(행 수준 보안, 로그인 서비스 준비).

## 저장소 안내

- 작업 규칙: [CLAUDE.md](CLAUDE.md) (Claude Code가 읽는 파일이자 팀 규칙)
- 공유 프로토타입(Figma Make): https://www.figma.com/make/6gkNENxyC2qfJKbfbHeD7y
- 기능 구성안(OT 반영): [docs/feature-plan.md](docs/feature-plan.md)
- 구조와 운영(1,400명 규모): [docs/architecture.md](docs/architecture.md)
- 설계 결정: [docs/decisions.md](docs/decisions.md)
- 디자인 변경 절차와 이력: [docs/design-handoff.md](docs/design-handoff.md), [docs/design-changelog.md](docs/design-changelog.md)
- 가상 학생과 정답: [docs/scenarios.md](docs/scenarios.md)
- 학교 기준 확인 현황: [docs/verified-facts.md](docs/verified-facts.md)

## 학교 데이터 연동 준비

> 발표용 한 줄: **채택되면 학교 API 주소만 꽂으면 된다. 계산과 화면은 그대로다.**

학교는 보안상 DB 스키마를 공개하지 않고, 채택된 팀에 API로 데이터를 준다고 답했다(2026-11-30). 그래서 학교 데이터가 들어올 연결 자리(`src/lib/school`: 체험 학생·더미 학생·학교 API 세 구현이 같은 인터페이스)와 우리가 원하는 API 명세([docs/api](docs/api/README.md), 읽기 전용·본인 것만·비밀번호 받지 않음)를 먼저 만들었다. 학생 데이터는 학교 공개 교육과정 위에서 만든 더미 60명으로 시험하고([docs/dummy-data.md](docs/dummy-data.md)), 학교가 권한 오라클로 옮길 때의 대응은 [docs/db/oracle](docs/db/oracle/README.md)에 있다.

## 이 저장소에 이미 들어 있는 것

| 부분 | 상태 |
|---|---|
| 졸업요건 판정(`src/lib/engine`) | 동작함. 세 층 규칙, 학번별 묶음, 트랙별 전공기초·필수·선택, 트랙 변경 시 일반선택 전환, 부전공·마이크로디그리, 대체 과목·재수강, 다른 전공에 들어간 필수 과목 감지, 졸업 시기 |
| 진로 로드맵(`src/lib/roadmap`) | 동작함. 학기별 계획 형식, 초안 자동 채우기(개설 학기·선수과목·18학점), 점검(9가지 문제), 달성률, 학기별 고를 수 있는 과목, 공개 로드맵 검색·가져오기 |
| 맞춤 비교과(`src/lib/extracurricular`) | 동작함. 트랙·희망 직무·부족한 역량으로 프로그램 추천(이유 포함), 800점까지 학기별 자동 계획(열리는 학기·학년·학기당 200점·이월 규정), 로드맵에 하나 넣기·채우기·다시 짜기. 프로그램 목록은 2026학년도 학교 목록(325개), 바꾸는 방법은 [docs/extracurricular-import.md](docs/extracurricular-import.md) |
| 트랙 변경 확인(`src/lib/change`) | 동작함. 트랙 변경·전부(과)·전공 더하기·MD의 신청 조건, 인정·전환 학점, 선수과목까지 넣은 졸업 시기 |
| 규칙 데이터(`src/data/curriculum`) | 트랙·학과 57개의 전공 과목은 학교 홈페이지 교육과정소개 표(2026-11-26, 적용 학번 2023은 가정), 교양은 학교 교양 교과목 표, 마이크로디그리 29개 과정(단위 파일 100개). 원자료는 `data-sources`. 트랙 변경 기준(`change-rules.json`)은 학교 안내 페이지 기준 |
| 테스트(`tests/`) | 1,950여 개 통과(2026-12-01, 처음 적을 때는 182개. 지금 값은 첫 화면 "숫자로 보면"). 체험 학생 8명(모두 가상)의 정답, 경계 상황, 맞춤 비교과 추천·계획, 데이터 검사, 교육과정표 변환 도구 |
| 화면 값(`src/features/*/viewModel.ts`) | 내 현황, 비교과와 역량, 트랙 변경 확인, 트랙 사이 과목 옮기기, 로드맵 점검 |
| 화면(`src/features/*/components`, `src/app/*/page.tsx`) | 체험 모드 화면 35개(`src/app`의 `page.tsx` 기준, 첫 화면 포함) + 다른 화면의 탭으로 합친 화면 11개(옛 주소는 새 자리로 넘어감). 메뉴는 홈·계획·현황·활동·도움 다섯 묶음(`src/features/hub/groups.ts`), 하위 메뉴 14개. 입력은 브라우저(localStorage)에만 저장(`src/features/demo`) |
| 교육과정표 변환(`scripts/curriculum-csv.mts`) | 엑셀 CSV → `catalog.json`, `units/*.json`. 방법은 [docs/curriculum-import.md](docs/curriculum-import.md) |
| Supabase(`supabase/migrations`) | 학생 데이터, 로드맵(10개·대표 1개), 공개 로드맵(공개자 숨김), 조합별 커뮤니티, 사용 기록, 관리자 통계 함수. Supabase 기본 권한을 흉내 낸 PostgreSQL 16에서 행 수준 보안 확인 |
| 디자인 기준값(`design/tokens.json`, `src/styles/tokens.css`) | Tailwind v4에서 클래스가 만들어지는 것을 확인함 |
| 아직 없음 | 로그인과 Supabase 저장(지금은 체험 모드 브라우저 저장), 학교 API 연결(연결 자리만 있음) |

## 처음 설정하기 (한 사람이 한 번)

준비물: Node.js 20 이상, Git, GitHub 계정, Supabase 계정, Claude Code. 명령은 Windows PowerShell과 macOS 터미널에서 똑같이 쓴다.

**1. Next.js 프로젝트 만들기**

```
npx create-next-app@16.4.6 hdh --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes
```

`--yes`는 남은 질문에 기본값을 고른다. 꾸러미는 16.4.6판으로 확인했다. 끝나면 `Success! Created hdh at ...`이 나온다. Git 저장소와 첫 커밋도 이때 만들어진다.

**2. 시작 꾸러미 넣기**

`HDH_시작꾸러미/repo` 폴더 안의 내용 전체를 방금 만든 `hdh` 폴더에 복사한다. 같은 이름의 파일(`README.md`, `.gitignore`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`)은 덮어쓴다(create-next-app이 만든 `public/` 그림 파일은 그대로 두어도 된다). 꾸러미의 `globals.css`와 `layout.tsx`가 디자인 기준값과 Pretendard 글꼴을 연결하고, Google 글꼴(Geist)은 쓰지 않는다.

```
# Windows PowerShell (hdh 폴더와 HDH_시작꾸러미 폴더가 같은 곳에 있을 때)
cd hdh
Copy-Item -Path ..\HDH_시작꾸러미\repo\* -Destination . -Recurse -Force

# macOS
cd hdh
cp -R ../HDH_시작꾸러미/repo/. .
```

**3. 필요한 패키지와 명령 등록**

```
npm i zod
npm i -D vitest @types/node@22
npm pkg set "scripts.test=vitest run" "scripts.typecheck=tsc --noEmit" "scripts.curriculum:import=node --experimental-strip-types scripts/curriculum-csv.mts"
```

create-next-app이 넣는 `@types/node` 20판은 vitest와 맞지 않아 설치가 멈춘다. 그래서 22판을 함께 설치한다.

**4. 테스트로 확인**

```
npm test
```

기대 결과:

```
 Test Files  9 passed (9)
      Tests  182 passed (182)
```

```
npm run typecheck
```

아무것도 출력되지 않으면 통과다.

**5. 화면으로 확인**

```
npm run dev
```

브라우저에서 http://localhost:3000 을 연다. "로그인"에서 가상 학생을 고르면 내 현황이 나온다. 김상상이면 "졸업까지 45학점, 비교과 280점 남았어요"가 보인다. 휴대폰 폭으로 보려면 개발자 도구에서 360px로 맞춘다.

바로가기: 주소 끝에 붙이면 그 학생으로 로그인한 상태에서 시작한다.

- `http://localhost:3000/#kim/roadmap` 김상상 로드맵 편집, `#kim/change` 트랙 바꾸면?, `#kim/portfolio` 포트폴리오
- `#han/change` 한다온 과목만 옮기기·부전공 더하기, `#han/requirements` 교양 세부 요건
- `#lee/status` 이새로이(1학년), `#park/design` 박보안 전공 설계, `#admin` 운영 대시보드

`npm run build`가 끝까지 성공하고 화면 주소 35개(`/`, `/status` 등)가 정적 페이지로 나오면 배포 준비가 된 것이다.

**6. GitHub에 올리기**

```
git add .
git commit -m "chore: HDH 시작 꾸러미"
gh repo create hdh --private --source=. --push
```

`gh`가 없으면 GitHub 웹에서 빈 저장소를 만든 뒤 안내대로 `git remote add origin …`과 `git push -u origin main`을 한다. 팀원 두 명을 Collaborator로 초대한다.

```
gh api -X PUT repos/<소유자>/hdh/collaborators/<팀원 GitHub 아이디> -f permission=push
```

초대받은 팀원은 메일이나 https://github.com/notifications 에서 수락한다.

main 보호 규칙("PR 필수, 승인 1명, 상태 검사(ci) 통과")은 GitHub Free의 비공개 저장소에서는 켤 수 없다. 저장소 소유자가 GitHub Pro(학생은 GitHub Education으로 무료)를 쓰면 Settings › Branches에서 켠다. 그 전까지는 "main에 바로 push하지 않고 PR로 합친다"를 팀 약속으로 지키고, PR마다 ci 결과를 확인한다.

**7. Supabase 연결**

supabase.com에서 프로젝트를 만든다(지역은 서울). 그다음:

```
npx supabase login
npx supabase init
npx supabase link --project-ref <프로젝트 ref>
npx supabase db push
```

`init`에서 VS Code 설정 생성을 물으면 N. `db push`는 `20261125000000_init.sql`을 적용할지 물은 뒤 `Finished supabase db push.`로 끝난다. 이어서:

```
npm i @supabase/supabase-js @supabase/ssr
```

`.env.example`을 복사해 `.env.local`을 만들고 Supabase 설정의 API 화면에서 주소와 키를 채운다. 비밀 키는 `.env.local`과 Vercel 환경 변수에만 넣는다.

Claude Code가 데이터베이스 구조를 직접 볼 수 있게 Supabase MCP를 이 프로젝트에만, 읽기 전용으로 연결한다.

```
claude mcp add --scope project --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<프로젝트 ref>&read_only=true&features=database,docs"
```

`.mcp.json`이 만들어진다(비밀 값이 없으므로 커밋한다). Claude Code에서 `/mcp` › supabase › Authenticate를 눌러 브라우저에서 로그인하면 연결된다. 팀원도 각자 한 번 로그인한다.

**8. Vercel 배포**

vercel.com에서 GitHub 저장소를 가져오고, 환경 변수에 `.env.local`과 같은 값을 넣는다. main에 합칠 때마다 자동으로 배포된다.

## Claude Code에 Figma 연결

```
claude plugin install figma@claude-plugins-official
```

Claude Code를 켜고 `/plugin` › Installed › figma를 고른 뒤 Enter를 눌러 Figma 계정으로 로그인한다. 프로토타입 화면을 보고 컴포넌트를 만들 때 Make 파일 주소를 함께 주면 된다.

## Claude Code로 시작할 때 첫 요청 예시

```
CLAUDE.md와 docs 폴더를 읽고, 1주차(11/25~12/1)에 할 일을 담당별로 정리해 줘. 코드는 아직 고치지 마.
```

```
docs/curriculum-import.md대로 기업ㆍ경제분석트랙 교육과정표 CSV(첨부)를 넣어 줘. 먼저 --write 없이 돌려 결과를 보여 주고,
내가 확인하면 --write로 쓰고 npm test를 돌려 줘. 시나리오 기대값이 깨지면 고치지 말고 어디가 다른지 보여 줘.
```

```
src/features/demo/state.tsx의 로드맵 저장을 Supabase roadmaps 표로 바꾸는 저장소(repository)를 만들어 줘.
체험 모드는 지금처럼 localStorage를 쓰고, 로그인하면 Supabase를 쓰게 같은 인터페이스로 나눠 줘.
RLS 정책은 supabase/migrations의 것을 그대로 쓰고, 계산 코드(src/lib)는 건드리지 마.
```

```
design/screens의 내 현황 화면과 src/features/status/components/Status.tsx를 비교해서 다른 곳을 표로 보여 줘.
고칠 때는 components와 content/ko.ts만 고치고, viewModel 테스트가 깨지면 멈춰.
```

## 프로토타입이 자주 바뀌는 동안의 1주차 계획 (끝남)

1주차(11/25~12/1)에 세운 계획이다. 지금은 모두 끝났고 기록으로 남긴다.

프로토타입이 계속 바뀌는 동안에는 화면을 공들여 만들수록 다시 만드는 일이 늘어난다. 디자인과 상관없는 데이터와 계산을 먼저 단단히 하고, 화면은 최소로 만든다.

| 담당 | 1주차에 할 일 |
|---|---|
| 기획·데이터 | 실제 교육과정표로 트랙 4개와 학과 1개의 규칙 데이터를 바꾼다. 다른 팀원이 원자료와 대조한다. 가장 오래 걸리는 일이다 |
| 계산 모듈·서버 | Supabase 적용, 가상 학생 계정 만들기, 시나리오 추가(1학년, 4학년, 재수강), 로드맵 생성기 시작 |
| 화면·사용성 | 체험 모드 화면(19개)이 이미 있으므로 Vercel에 배포하고, Figma Make로 화면을 확정해 가며 사용성 점검(5명) 준비 |

1주차가 끝났다는 기준: 배포 주소에서 가상 학생 김상상의 내 현황과 로드맵 편집이 동작한다.

## 폴더

```
src/data/curriculum   규칙 데이터(원본)              src/features   화면별 viewModel과 컴포넌트, demo(체험 모드 상태)
src/data/scenarios    가상 학생                      src/components 공통 부품(ui, ClientOnly)
src/lib/curriculum    데이터 형식, 묶음 고르기          src/app        라우트(화면마다 page.tsx 한 줄)
src/lib/engine        판정·과목 옮기기·졸업 시기·비교    src/content    화면 문구
src/lib/roadmap       로드맵 형식·초안·점검·학기 계산    src/styles     디자인 기준값
src/lib/change        트랙 변경·전부(과)·전공 더하기     supabase       스키마와 확인 스크립트
scripts               교육과정표(CSV) 변환             design, docs   기준값·로고·기준 화면, 결정·이력·시나리오·학교 기준
```

주요 폴더만 적었다. 전체 폴더와 가져오는 방향은 [CLAUDE.md](CLAUDE.md) "폴더 구조와 의존 방향".
