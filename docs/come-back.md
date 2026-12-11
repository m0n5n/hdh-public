# 다시 찾아오게 하기(V-3)

결정은 `docs/decisions.md` 35(D-021). 매일 오게 하는 장치(출석 도장·연속 방문·점수·매일 알림)는 넣지 않고, 학생이 어차피 고민하는 시기에 홈이 먼저 할 일을 내민다.

## 1. 홈 맨 위 시기별 할 일 카드(한 번에 하나)

시기는 `currentMoment(today, calendar, student)`(`src/lib/calendar/moment.ts`)가 고르고, 문장은 `src/features/home/moment.ts`(`src/content/ko.ts` `comeBack.moment`). 기준 날짜는 학사일정 화면의 체험 날짜(없으면 한국 날짜 오늘). 위 줄이 앞선다(겹치면 위 카드 하나만).

| 차례 | 시기(학사일정에서 찾는 날) | 조건 | 카드 문장 | 근거 데이터(카드 아래 작게) |
|---|---|---|---|---|
| 1 | 트랙변경 신청 시작 30일 전 ~ 끝 날(학과 소속은 다전공 신청) | 학생 값에 바꾸기 계획(`plannedChange`)이 있을 때만. 신청 학기가 신청 가능 학기의 마지막이면 경고 줄 | "융합보안학과로 바꾸려면 2027.1.18~1.22에 트랙변경 신청을 해요" + "7학기라 마지막 기회일 수 있어요(학사운영팀 확인)" | 학부 학사일정 「트랙변경 신청」 기간 |
| 2 | 이 학생 학년의 수강신청 첫날 14일 전 ~ 그날 | 다음 학기 계획 과목이 있으면 목록, 없으면 빠른 계획 | "다음 학기에 넣을 과목 ○개 정해 뒀어요" + 과목명·코드·학점 목록, "과목 목록 복사" / 없으면 "다음 학기 계획이 아직 없어요" + "질문 3개로 계획 만들기" | 「○학년 수강신청」 날짜 |
| 3 | 종강 다음 날 ~ 학기 마무리 끝(방학 시작 뒤 2주, `cycle.ts` WRAP_UP_DAYS) | 이번 학기 계획 과목이 있을 때 | "이번 학기 성적을 넣으면 졸업까지 남은 학점이 바뀌어요" + 들었어요/못 들었어요 한 번에 표시(못 들은 과목은 로드맵에서 접음) · 성적표 붙여넣기 | 「종강」 날짜 · "성적 공개일은 학사일정에 없어 종강 뒤로 봤어요(확인 필요)" |
| 4 | 기말고사·보강 주 첫날 ~ 종강 | 늘 | "이번 학기를 돌아볼 때예요" → 할 일 › 학기 돌아보기 | 「기말고사, 보강 주」 ~ 종강 |
| 5 | 개강 ~ 그 학기 수강신청 포기 끝 날 | 이번 학기 계획 과목이 있을 때 | "이번 학기 목표: 계획한 ○과목 끝까지 듣기" | 「개강」 ~ 「수강신청 포기」 |
| 6 | 위 시기가 아닐 때 | 내 트랙·학과(연간 목록의 단위)와 이어졌거나 부족한 역량을 채우는 모집 중 비교과가 있을 때(`matchRecruits`) | "내게 맞는 비교과 모집이 있어요" + 이름·포인트·마감(D-n) · 이유 | 스마트자기관리시스템 모집 목록(기준일) 신청 기간 |

### 데이터가 없어 끈(또는 대신한) 시기
- **성적 발표일**: 학사일정에 성적 공개·정정 기간이 없다. 카드 3은 "종강 다음 날"부터로 대신하고 근거 줄에 확인 필요를 적었다. 학교 일정에 성적 공개일이 생기면 `moment.ts` termClose에서 그 일정을 쓰면 된다.
- **2027학년도 1학기 개강 뒤**: 학사일정 파일이 2027.2.26(겨울방학 종료)까지라 2027-1 학기 시작·학기 끝·성적 카드는 나오지 않는다(카드 없음).
- **비교과 모집**: 모집 목록은 2026.11.26 기준 한 장이다. 신청 기간이 모두 지난 뒤(2027.3월부터)는 카드가 없다. 학기마다 `docs/extracurricular-import.md`로 새로 받는다.
- **다전공(부전공·MD 더하기) 계획**: 학생 값의 바꾸기 계획은 제1·제2 자리 바꾸기만 있어, 트랙제 학생이 "부전공을 더할 계획"이면 카드를 내지 않는다. 학과 소속 학생의 바꾸기 계획은 다전공 신청 기간으로 본다(체험 학생 가운데는 없음).

## 2. 이번 주 할 일

홈 "곧 마감" 구역을 결론(3문장) 바로 아래로 옮기고 이름을 "이번 주 할 일"로 바꿨다(새 구역을 더하지 않음). 내용은 그대로(학사일정 신청 기간·자격증 접수·비교과 모집 마감, 7일 안, 가까운 순 3줄, "지금 할 일"에 있는 마감은 뺀다). 누르면 할 일 화면으로: 학사일정·자격증은 할 일 › 학사일정 탭, 비교과 모집은 비교과 화면(할 일 화면에 모집 목록이 없어서), "할 일 전체"는 할 일.

## 3. 지난 방문 뒤 바뀐 것

- 방문 기록 `hdh-visits-v1`(`src/features/home/visits.ts`, `store`로만 저장, 막히면 이번 방문 동안만): `{ visits, last, prev, dismissed }`. 다른 날 오면 방문 수 +1, 앞 방문 날을 `prev`에.
- `changesSince`(`src/lib/inbox/since.ts`)가 `prev` 뒤부터 오늘까지 센다: 새로 열린 신청 기간 · 마감이 7일 안으로 들어온 일정(지난 방문 때는 7일 밖) · 학교 자료 갱신(업데이트 노트 `kind: data`) · 새 비교과 모집. 다 0이면 줄이 없다. 닫으면 다음 방문까지 안 보인다.

## 4. 캘린더 알림(서버 없이)

- 할 일 › 학사일정 탭의 캘린더 파일(.ics)에, 내 계획의 마감마다 VALARM 두 개: 마감(끝 날) 3일 전 오전 9시, 당일 오전 9시(한국 시각 → UTC 0시 절대 시각, `alarmTrigger`). 대상: 트랙변경 신청, 학년별·신입생 수강신청, 다전공 신청, 비교과 마감(내게 맞는 모집 중 마감 가까운 3개를 새로 고를 수 있게 함). 휴학·복학, 수강 포기, 계절학기 같은 일정과 상담·자격증 일정에는 달지 않는다.
- 할 일 화면에 "휴대폰 캘린더에 넣기"(아이폰·안드로이드 한 줄씩).
- 웹 푸시는 넣지 않았다(서버 키 필요). 붙이는 방법은 `docs/web-push.md`.
- 홈 화면에 추가 안내(`hdh-install-hint`)는 두 번째 방문(다른 날)부터, 닫으면 다시 안 뜬다.

## 5. 누름 기록과 재방문 통계

### 새 이벤트 이름(개인 정보 없음)
| 이름 | 언제 | props |
|---|---|---|
| `moment_card_tap` | 시기별 카드의 버튼·복사·성적 표시 저장·성적표 붙여넣기 | `moment`: 카드 종류(`track-change`·`registration`·`grades`·`term-end`·`term-start`·`recruit`), `action`: `go`·`copy`·`grades-save`·`secondary` |
| `weekly_todo_tap` | 이번 주 할 일 한 줄 · "할 일 전체" | `kind`: 알림 종류 또는 `all` |
| `changed_since_tap` | 바뀐 것 줄의 알림함 보기 · 닫기 | `action`: `open`·`dismiss` |

체험 모드에서는 브라우저 사용 기록(`hdh-demo-v1` events)에만 쌓이고, 관리자 화면 "다시 찾아온 비율(이 체험 기록)"이 센다(`src/features/home/comeBack.ts` `returnRates`·`comeBackTaps`).

### usage_events 이름 검사에 더할 것(SQL 초안, 마이그레이션 아님)
로그인 서비스에 붙일 때 `npx supabase migration new come_back_events`로 새 파일을 만들어 옮긴다. 앞 마이그레이션(20261128000000_feedback.sql)의 이름은 그대로 두고 세 개만 더한다. 실행하지 않았다.

```sql
alter table public.usage_events drop constraint usage_events_name_check;
alter table public.usage_events add constraint usage_events_name_check check (name in (
  'screen_view', 'roadmap_create', 'roadmap_edit', 'roadmap_set_representative', 'roadmap_share', 'roadmap_import',
  'draft_create', 'change_check', 'combo_simulate', 'plan_problem_shown', 'portfolio_export', 'community_post', 'search',
  'consult_card_create', 'consult_share_create', 'consult_topic_view', 'consult_note_create',
  'feedback',
  'moment_card_tap', 'weekly_todo_tap', 'changed_since_tap'
));
```

### 기능별 7일 안 재방문(운영자 함수 초안, 새 표 없음)
`screen_view`가 이미 있어 새 표는 필요 없다. 학생마다 그 화면을 연 날 뒤 1~7일 안에 다시 연 날의 비율을 센다(체험 통계 `returnRates`와 같은 방법).

```sql
create or replace function public.admin_return_rate(p_from date, p_to date)
returns table (screen text, visit_days bigint, returned_days bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.admin_assert_staff();
  return query
    with days as (
      select distinct e.user_id, e.screen, (e.created_at at time zone 'Asia/Seoul')::date as d
      from public.usage_events e
      where e.name = 'screen_view' and e.created_at >= p_from and e.created_at < p_to + 1
    )
    select a.screen, count(*),
           count(*) filter (where exists (
             select 1 from days b where b.user_id = a.user_id and b.screen = a.screen and b.d between a.d + 1 and a.d + 7))
    from days a
    group by a.screen
    order by a.screen;
end;
$$;

-- 시기별 카드 누름 수(카드 종류별)
-- select props->>'moment' as moment, count(*) from public.usage_events where name = 'moment_card_tap' group by 1;
```
