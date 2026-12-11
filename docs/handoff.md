# 작업 이어 가기(handoff)

다른 컴퓨터에서 이 저장소만 받아도 작업을 이어 갈 수 있게 정리한 문서다. 저장소 바깥에 있던 학교 자료(글자 자료만)는 `data-sources/school/`에, 다음 작업 지시문은 `docs/prompts/`에 넣었다(2026-11-26).

## 1. 지금까지 머지된 PR

`git log --merges main`과 `gh pr list --state merged` 기준(2026-11-26).

| PR | 브랜치 | 내용 |
|---|---|---|
| #1 | `docs/korean-replies` | docs: 대화 언어를 한국어로 정함 |
| #2 | `docs/agents-rules` | docs: AGENTS.md에 HDH 팀 규칙 안내 추가 |
| #3 | `chore/gitignore` | chore: `.claude/settings.local.json`을 `.gitignore`에 추가 |
| #4 | `design/readability` | design(D-007): 글씨 줄이기, 행동은 버튼으로, 역할별 색 |
| #5 | `design/readability-2` | design(D-008): 졸업요건·비교과와 역량에 D-007 원칙 적용 |
| #6 | `data/certifications` | 트랙 관련 자격증(신청 사이트 연결·다음 시험 일정) |
| #8 | `design/roadmap-main` | design(D-009): 첫 화면에 진로 로드맵 그림, 메뉴를 진로 로드맵 중심으로 |
| #9 | `feat/credits-board` | feat: 트랙 이수 현황판, 메뉴 정리, 디자인 다듬기(D-010) |
| #10 | `data/real-curriculum` | data: 4개 단위 교육과정을 학교 홈페이지 교육과정소개 표로 교체(적용 학번 2023 가정) |
| #11 | `feat/extracurricular-real` | feat: 비교과를 학교 실제 자료로, 8학기 차 400 한도, 모집 중·한성인재인증·자격증 포인트 |

#7은 머지되지 않았다.

## 2. 다음 작업

아래 D 작업은 끝났다(2026-11-27까지 머지). 지금 진행할 지시문은 `docs/prompts/next/`(V), 끝난 지시문은 `docs/prompts/done/`(M·P·R·S·T·U)에 있다. 1번 표 뒤의 PR은 `git log --merges main`으로 본다.

(끝남) [`docs/prompts/D-units-notices-overseas.md`](prompts/D-units-notices-overseas.md)의 코드 블록을 Claude Code에 그대로 보낸다. 내용은 다음 세 가지다.

1. 나머지 트랙·학과 53개를 학교 실제 교육과정으로 추가
2. 현장실습·IPP·추천채용·교환학생·해외 프로그램 공지 모아 보기
3. 교환학생·방문학생·해외연수·해외현장실습 등을 로드맵에 넣고 졸업에 주는 영향을 학교 규정으로 계산

필요한 자료는 모두 `data-sources/school/`에 있다(설명은 `data-sources/README.md`).

## 3. 새 컴퓨터 준비 순서

1. 설치: [Node.js LTS](https://nodejs.org/), [Git](https://git-scm.com/), [GitHub CLI](https://cli.github.com/)
2. GitHub 로그인
   ```
   gh auth login
   ```
3. 저장소 받기와 확인. Windows는 받기 전에 줄바꿈을 LF로 둔다. Git for Windows 기본값(`core.autocrlf=true`)이면 JSON이 CRLF로 풀려 `tests/curriculum-csv.test.ts`의 catalog.json 모양 비교가 실패한다.
   ```
   git config --global core.autocrlf input
   gh repo clone m0n5n/hdh
   cd hdh
   npm install
   npm test
   ```
4. 커밋 작성자 메일은 GitHub noreply 주소로 둔다(GitHub → Settings → Emails에 보이는 `숫자+아이디@users.noreply.github.com`).
   ```
   git config user.email "<GitHub noreply 주소>"
   ```
5. [Claude Code](https://docs.claude.com/en/docs/claude-code) 설치
6. `hdh` 폴더에서 `claude` 실행
7. Claude Code에서 `/mcp`를 열고 `supabase`, `figma`를 각각 Authenticate
8. `.env.local`은 지금 체험 모드(브라우저 저장)만 쓰므로 없어도 된다. Supabase 서버 저장을 켤 때 만든다.
