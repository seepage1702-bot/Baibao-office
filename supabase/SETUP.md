# ⚙️ B안 단톡방 — 무료 Supabase 연결 가이드 (0원 · 약 2분)

> `chat/` 화면은 **연결 없이도 데모 모드**로 바로 쓸 수 있습니다.
> 아래 순서를 하면 셋톡처럼 **진짜 실시간 방**(WebSocket) + **5인 전담 즉답**(바오바오·뮤즈·제미나이·챗GPT·클로드)으로 바뀝니다.
> 결제 정보는 어디에도 넣지 않습니다. Supabase 무료 플랜 + Google AI Studio 무료 키면 0원입니다.

| 준비물 | 어디서 | 비용 |
|---|---|---|
| Supabase 계정 | https://supabase.com (GitHub 로그인 가능) | 0원 |
| 제미나이 API 키 | https://aistudio.google.com/apikey | 0원 (카드 등록 없음) |

---

## 0. 먼저 알아 둘 것

- `chat/`은 **두 모드**로 동작합니다.
  - **데모 모드** — 브라우저에만 저장. AI 답변은 화면 시뮬레이션(`DEMO` 태그)입니다.
  - **실시간 모드** — Supabase에 저장되고, 다른 기기에서도 같은 방을 봅니다. `@이름`(5인 전원)을 부르면 Edge Function이 그 멤버 이름으로 1~3초 안에 답합니다.
  - 다만 5역 모두 같은 제미나이 무료 모델이 맡으므로, `뮤즈`·`챗GPT`·`클로드` 답에는 말풍선 하단에 **즉답 대역(Gemini)** 배지가 붙습니다. 진짜 본체 답은 `🤖 답 옮겨 오기`로 넣으면 됩니다.
- 브라우저에는 **anon 키**만 넣습니다. `service_role` 키는 절대 넣지 마세요(넣으면 방 키가 무의미해집니다).
- 방은 **방 ID(uuid) + 방 키** 두 가지로 열립니다. 방 키는 비밀번호와 같습니다.

---

## 1단계 · Supabase 프로젝트 만들기 (약 40초)

1. https://supabase.com/dashboard → **New project**
2. 이름은 아무거나(예: `baibao-chat`), 리전은 가까운 곳(**Northeast Asia (Tokyo)** 권장)
3. Database Password는 자동 생성 그대로 두고 **Create new project** → 1~2분 기다립니다
4. 좌측 **Project Settings → API** 에서 두 값을 복사해 둡니다
   - **Project URL** — `https://xxxx.supabase.co`
   - **anon public** 키 — `eyJ…` 로 시작하는 긴 문자열

> 무료 플랜은 카드 등록 없이 시작됩니다. 프로젝트 수·DB 용량·Realtime 동시 접속·Edge Function 호출 수 같은 한도는 시점에 따라 바뀌니, 대시보드 **Settings → Usage** 또는 Supabase 요금 페이지의 최신 값을 확인하세요.

---

## 2단계 · 스키마 넣기 (약 20초)

1. 좌측 **SQL Editor** → **New query**
2. 이 저장소의 **`supabase/schema.sql` 전체**를 복사해 붙여넣기
3. **Run** (또는 `Ctrl/Cmd + Enter`)

성공하면 `rooms` · `participants` · `messages` 세 테이블과 RLS 정책, Realtime 등록, `create_room()` 함수가 한 번에 생깁니다.

확인:

```sql
select table_name from information_schema.tables
where table_schema = 'public' order by table_name;
-- messages, participants, rooms 가 보이면 정상
```

---

## 3단계 · 제미나이 Edge Function 배포 (약 40초)

### 3-1. 무료 API 키

1. https://aistudio.google.com/apikey → **Create API key** (카드 등록 없음)
2. `AIza…` 로 시작하는 키를 복사

### 3-2. 함수 배포 (대시보드 방식 · CLI 없이)

1. 좌측 **Edge Functions** → **Deploy a new function** → **Via Editor**
2. 이름을 정확히 **`gemini-reply`** 로 입력
3. 이 저장소의 **`supabase/functions/gemini-reply/index.ts` 전체**를 붙여넣고 **Deploy**
4. **Secrets(또는 Manage secrets)** 에서 추가
   - 이름 `GEMINI_API_KEY`, 값 `AIza…`
   - (선택) `GEMINI_MODELS` — 예: `gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite`

### 3-2′. CLI 방식 (익숙하면 이쪽이 빠름)

```bash
supabase login
supabase link --project-ref <프로젝트 ref>
supabase functions deploy gemini-reply --no-verify-jwt
supabase secrets set GEMINI_API_KEY=AIza...
```

> `--no-verify-jwt` 는 브라우저(anon 키)에서 바로 부르기 위한 설정입니다. 함수 자체가 **방 키 해시 검사**로 문을 지키므로, 아무나 호출해도 그 방의 대화에는 접근하지 못합니다. 키를 노출하지 않으려면 함수 안에서 `GEMINI_API_KEY` 만 쓰면 됩니다.

### 3-3. 모델 이름에 대해 (정직하게)

모델 이름은 시점에 따라 바뀝니다. 위 체인(`gemini-3.5-flash-lite` → `gemini-3.6-flash` → `gemini-3.8-flash`)은 우리 팀 문서 기준이고, **없는 이름이면 자동으로 다음 후보로 넘어갑니다**. AI Studio의 모델 목록을 보고 지금 되는 이름을 `GEMINI_MODELS` 시크릿으로 지정하는 게 가장 확실합니다. 401/403(키 문제)은 폴백하지 않고 바로 실패합니다.

---

## 4단계 · 방 만들기 (약 10초)

SQL Editor에서 **한 번** 실행합니다. 방 키는 6자 이상, 남에게 보여 주지 마세요.

```sql
select id, title, leader_agent, ai_only_when_mentioned, created_at
from public.create_room(
  '바오바오 단톡방',       -- 방 제목
  'my-room-key-123',      -- 방 키 (6자 이상, 비밀번호처럼)
  'baobab',               -- 팀장 AI
  true                    -- 멘션된 AI만 답변(교통정리 기본 ON)
);
```

돌려받은 **`id`(uuid)** 와 위에서 정한 **방 키**를 기억해 둡니다.
방을 하나 더 만들려면 같은 SQL을 다른 제목·키로 다시 실행하면 됩니다.

---

## 5단계 · 채팅 화면 연결

1. https://seepage1702-bot.github.io/Baibao-office/chat/ 접속
2. 우상단 **⚙️** → 아래 네 칸 입력

| 칸 | 값 |
|---|---|
| Supabase URL | `https://xxxx.supabase.co` |
| Anon Key | `eyJ…` |
| 방 키 | 4단계에서 정한 키 |
| 방 ID | 4단계에서 돌려받은 uuid |

3. **연결하고 방 열기** → 상단이 `실시간 연결됨`으로 바뀌면 성공
4. `@제미나이 이 방 구조 어때?` 라고 보내 보세요. 1~3초 안에 제미나이가 답합니다.
5. `@뮤즈`, `@챗GPT`, `@클로드`, `@바오바오` 도 같은 방식으로 답합니다. `@전체`(또는 `@다들`)를 부르면 주요 3명(바오바오→뮤즈→제미나이)이 순서대로 답합니다.

---

## 무엇이 어떻게 동작하나

```
브라우저(chat/)
  ├─ 읽기/쓰기 ── PostgREST ── x-room-key 헤더 ── RLS(sha256 비교) ── messages
  ├─ 실시간 ───── Realtime WebSocket ── 새 messages 행 push
  └─ @이름 5인 ── Edge Function(gemini-reply, body.agent) ── Gemini API ── 그 멤버 이름으로 messages insert
                                    └─ Realtime 이 방에 밀어 줌
```

| 파일 | 역할 |
|---|---|
| `supabase/schema.sql` | 테이블·RLS·Realtime·`create_room()` |
| `supabase/functions/gemini-reply/index.ts` | 5인 페르소나(공용 맥락·자기 상태·시냅스 요약)로 호출 + 그 이름으로 게시 |
| `chat/index.html` · `chat.css` · `chat.js` | 카톡형 UI, 데모/실시간 이중 모드 |

### 보안 설계 (RLS)

- 요청 헤더 `x-room-key` 를 **sha256** 으로 바꿔 `rooms.room_key_hash` 와 비교합니다. 원문 키는 DB에 저장되지 않습니다.
- `messages` · `participants` 는 **같은 방 키를 가진 요청만** 읽고 쓸 수 있습니다.
- `rooms` 는 키가 맞는 방만 조회되고, 직접 수정은 막혀 있습니다.
- 방 삭제·메시지 삭제 정책은 두지 않았습니다(사고 방지). 필요하면 SQL Editor에서 직접.
- 방 키가 새면: `update public.rooms set room_key_hash = encode(extensions.digest('새-키','sha256'),'hex') where id = '<방 id>';` 로 교체하고, 앱 ⚙️에서 새 키로 다시 연결하세요.

---

## 문제 해결

| 증상 | 원인 · 해결 |
|---|---|
| `방을 찾지 못했어요` | 방 ID 오타, 또는 방 키 불일치. SQL로 `select id,title from rooms;` 확인 |
| `방 조회 실패 — permission denied` | `schema.sql` 의 RLS/GRANT 부분이 일부만 실행됨. 파일 전체를 다시 Run |
| `function extensions.digest does not exist` | pgcrypto 위치가 다름 → `create extension if not exists pgcrypto;` 실행 후 함수의 `extensions.digest` 를 `digest` 로 바꿔 다시 Run |
| 메시지는 보이는데 새 메시지가 안 뜸 | Realtime 미동작. 앱이 자동으로 **3초 폴링**으로 대체하므로 최대 3초면 뜹니다. 즉시성이 필요하면 아래 1·2 확인 |
| ↑ 1. Realtime 확인 | 대시보드 **Database → Publications** 에서 `supabase_realtime` 에 `messages`, `participants` 가 있는지 확인 |
| ↑ 2. RLS 와 Realtime | Realtime 은 구독자 JWT로 RLS를 검사합니다. 우리 정책은 HTTP 헤더 기반이라 프로젝트에 따라 실시간 push가 막힐 수 있어, 앱은 폴링을 항상 함께 돌립니다 |
| `제미나이 호출 실패 — 404` | 함수 이름이 `gemini-reply` 인지, 배포 상태인지 확인 |
| `GEMINI_API_KEY 시크릿이 없습니다` | 3-2의 Secrets 등록 누락 |
| `모든 모델이 응답하지 않았습니다` | `GEMINI_MODELS` 에 지금 존재하는 모델명을 지정 (AI Studio 모델 목록 확인) |
| `429` | 방당 1분 16회(자율 티키타카 8턴 대응) 제한 또는 무료 티어 쿼터. 잠시 뒤 재시도 |
| `401/403` | 키가 잘못됐거나 프로젝트가 정지. AI Studio에서 키 재발급 |

---

## 비용 메모

- Supabase 무료 플랜 + Gemini 무료 티어 조합이면 **0원**입니다.
- 무료 한도를 넘으면 유료로 자동 전환되지 않고 **요청이 거절**됩니다(카드 미등록 시).
- 대화가 쌓이면 DB 용량을 씁니다. 오래된 대화는 SQL로 정리하세요:
  `delete from messages where created_at < now() - interval '90 days';`
- Gemini 무료 티어의 분당·일일 한도는 모델과 시점에 따라 다릅니다. 한도에 부딪히면 함수가 429를 돌려주고, 방에는 안내 문구가 뜹니다.
