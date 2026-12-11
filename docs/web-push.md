# 로그인 서비스에서 웹 푸시를 붙이는 방법(초안, V-3)

이번 공모전판(체험 모드)에는 웹 푸시를 넣지 않았다. 알림은 캘린더 파일(.ics)의 미리 알림(VALARM, 3일 전·당일 오전 9시)으로만 준다(`docs/decisions.md` 35, D-021). 아래는 로그인 서비스(Supabase 또는 학교 서버)로 옮길 때의 순서다. **키는 만들지 않았고 저장소에 두지 않는다.**

## 1. 키(VAPID)
- 배포 담당자가 배포 환경에서 한 번 만든다(예: `npx web-push generate-vapid-keys`). 저장소·이슈·채팅에 붙이지 않는다.
- 공개 키는 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`(브라우저가 구독할 때 쓴다), 비밀 키는 `VAPID_PRIVATE_KEY`(서버만, `NEXT_PUBLIC_` 금지)로 배포 환경 변수에 둔다. 연락처(`VAPID_SUBJECT`)는 팀 공용 주소로.

## 2. 구독 표(SQL 초안, 마이그레이션 아님)
실제로 붙일 때 `npx supabase migration new push_subscriptions`로 새 파일을 만들고 아래를 옮긴다. 이 문서의 SQL은 실행하지 않았다.

```sql
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  -- 학생이 고른 알림 종류만(매일 알림은 없다): 'track-change', 'registration', 'extra-unit', 'recruit'
  kinds text[] not null default array['track-change', 'registration', 'extra-unit']::text[],
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "본인 구독만 읽기" on public.push_subscriptions for select using (user_id = auth.uid());
create policy "본인 구독만 넣기" on public.push_subscriptions for insert with check (user_id = auth.uid());
create policy "본인 구독만 지우기" on public.push_subscriptions for delete using (user_id = auth.uid());
```

## 3. 보내는 쪽
- 서버(예약 작업, 하루 한 번)가 학사일정(`src/data/calendar`)과 학생의 대표 로드맵으로 `alertsFor`·`currentMoment`(`src/lib/calendar`)를 돌려, 마감 3일 전·당일인 일정만 보낸다. 계산은 지금 브라우저와 같은 함수다(같은 입력 → 같은 결과).
- 알림 본문에는 일정 이름과 날짜만 넣는다(성적·학점·이름 금지). 누르면 홈(`/`)을 연다.
- 410/404 응답(구독 만료)은 그 줄을 지운다.

## 4. 브라우저 쪽
- 서비스 워커(`public/sw.js`)에 `push`·`notificationclick` 처리를 더한다.
- 권한 요청은 첫 방문에 띄우지 않는다. 학생이 할 일 화면의 "휴대폰 캘린더에 넣기" 옆 "브라우저 알림 받기"를 눌렀을 때만 묻는다.
- 아이폰은 홈 화면에 추가한 앱(iOS 16.4 이상)에서만 웹 푸시를 받는다. 그래서 캘린더 파일 안내를 계속 둔다.
