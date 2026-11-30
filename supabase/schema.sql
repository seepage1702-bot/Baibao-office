-- ═══════════════════════════════════════════════════════════════════
-- 바오바오 오피스 · B안 실시간 AI 단톡방 — Supabase 스키마
-- 사용법: Supabase 대시보드 → SQL Editor → 아래 전체를 붙여넣고 Run (한 번만)
-- 비용: 무료 플랜 0원. 카드 등록 없이 시작할 수 있습니다.
-- 보안: 브라우저에는 anon 키만 씁니다. service_role 키는 절대 클라이언트에 넣지 마세요.
-- ═══════════════════════════════════════════════════════════════════

-- 0) 확장 · 해시 함수 ------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- 요청 헤더의 x-room-key 를 sha256 으로 바꿔 비교합니다 (원문 키는 DB에 저장하지 않음)
create or replace function public.request_room_key_hash()
returns text
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select encode(
           extensions.digest(
             coalesce(((current_setting('request.headers', true))::json ->> 'x-room-key'), ''),
             'sha256'
           ),
           'hex'
         );
$$;

-- 1) 테이블 ----------------------------------------------------------
create table if not exists public.rooms (
  id                     uuid primary key default gen_random_uuid(),
  title                  text not null check (char_length(btrim(title)) between 1 and 80),
  room_key_hash          text not null,               -- sha256(방 키). 원문 키는 저장하지 않습니다
  owner_key_hash         text,                        -- 방 관리자용(선택). 지금은 room_key_hash 와 같게 둡니다
  leader_agent           text not null default 'baobab'
                         check (leader_agent in ('baobab','muse','gemini','chatgpt','claude')),
  ai_only_when_mentioned boolean not null default true,
  created_at             timestamptz not null default now()
);

create table if not exists public.participants (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.rooms(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 40),
  role         text not null check (role in ('owner','guest','ai')),
  agent_kind   text check (agent_kind in ('baobab','muse','gemini','chatgpt','claude')),
  avatar_emoji text not null default '🙂',
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (room_id, name)
);

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  sender_name text not null check (char_length(btrim(sender_name)) between 1 and 40),
  sender_kind text not null check (sender_kind in ('owner','guest','ai','system')),
  content     text not null check (char_length(btrim(content)) between 1 and 4000),
  reply_to_id uuid references public.messages(id) on delete set null,
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists messages_room_created_idx
  on public.messages (room_id, created_at desc);
create index if not exists participants_room_idx
  on public.participants (room_id);
create index if not exists messages_reply_idx
  on public.messages (reply_to_id) where reply_to_id is not null;

-- 2) 방 만들기 RPC ---------------------------------------------------
-- 방 키는 서버(SQL)에서 해시해서 저장합니다. 클라이언트가 해시를 계산할 필요 없음.
create or replace function public.create_room(
  p_title text,
  p_room_key text,
  p_leader_agent text default 'baobab',
  p_ai_only_when_mentioned boolean default true
)
returns public.rooms
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_key   text := btrim(coalesce(p_room_key, ''));
  v_hash  text;
  v_room  public.rooms;
  v_leader text := coalesce(nullif(btrim(coalesce(p_leader_agent, '')), ''), 'baobab');
begin
  if char_length(v_key) < 6 then
    raise exception '방 키는 6자 이상이어야 합니다';
  end if;
  if v_leader not in ('baobab','muse','gemini','chatgpt','claude') then
    raise exception 'leader_agent 값이 올바르지 않습니다: %', v_leader;
  end if;

  v_hash := encode(extensions.digest(v_key, 'sha256'), 'hex');

  insert into public.rooms (title, room_key_hash, owner_key_hash, leader_agent, ai_only_when_mentioned)
  values (left(btrim(p_title), 80), v_hash, v_hash, v_leader, coalesce(p_ai_only_when_mentioned, true))
  returning * into v_room;

  insert into public.participants (room_id, name, role, agent_kind, avatar_emoji)
  values
    (v_room.id, '대장',   'owner', null,       '🧑‍✈️'),
    (v_room.id, '바오바오', 'ai',    'baobab',  '👑'),
    (v_room.id, '뮤즈',    'ai',    'muse',    '🎨'),
    (v_room.id, '제미나이', 'ai',    'gemini',  '✨'),
    (v_room.id, '챗GPT',   'ai',    'chatgpt', '🤖'),
    (v_room.id, '클로드',   'ai',    'claude',  '🧠')
  on conflict (room_id, name) do nothing;

  return v_room;
end;
$$;

-- 방 키 회전: update public.rooms set room_key_hash = encode(extensions.digest('새키','sha256'),'hex') where id = '...';
grant execute on function public.create_room(text, text, text, boolean) to anon, authenticated;
grant execute on function public.request_room_key_hash() to anon, authenticated;

-- 3) RLS — 방 키를 아는 사람만 그 방을 읽고 쓸 수 있습니다 -------------
alter table public.rooms        enable row level security;
alter table public.participants enable row level security;
alter table public.messages     enable row level security;

-- rooms: 자기 방 키와 일치하는 방만 조회
drop policy if exists rooms_select_by_key on public.rooms;
create policy rooms_select_by_key on public.rooms
  for select to anon, authenticated
  using (room_key_hash = public.request_room_key_hash());

-- rooms: 직접 생성/수정 금지 (생성은 create_room RPC, 수정은 SQL Editor에서만)
drop policy if exists rooms_no_write on public.rooms;
create policy rooms_no_write on public.rooms
  for update to anon, authenticated
  using (false) with check (false);

-- participants: 같은 방 키를 가진 사람만 조회·등록
drop policy if exists participants_select_by_key on public.participants;
create policy participants_select_by_key on public.participants
  for select to anon, authenticated
  using (exists (
    select 1 from public.rooms r
    where r.id = participants.room_id
      and r.room_key_hash = public.request_room_key_hash()
  ));

drop policy if exists participants_insert_by_key on public.participants;
create policy participants_insert_by_key on public.participants
  for insert to anon, authenticated
  with check (
    role in ('guest','ai')
    and exists (
      select 1 from public.rooms r
      where r.id = participants.room_id
        and r.room_key_hash = public.request_room_key_hash()
    )
  );

-- messages: 같은 방 키를 가진 사람만 조회·작성. system 은 앱이 아니라 서버만 씁니다.
drop policy if exists messages_select_by_key on public.messages;
create policy messages_select_by_key on public.messages
  for select to anon, authenticated
  using (exists (
    select 1 from public.rooms r
    where r.id = messages.room_id
      and r.room_key_hash = public.request_room_key_hash()
  ));

drop policy if exists messages_insert_by_key on public.messages;
create policy messages_insert_by_key on public.messages
  for insert to anon, authenticated
  with check (
    sender_kind in ('owner','guest','ai')
    and exists (
      select 1 from public.rooms r
      where r.id = messages.room_id
        and r.room_key_hash = public.request_room_key_hash()
    )
  );

-- 삭제·수정 정책은 두지 않습니다 (실수로 대화가 지워지지 않게). 필요하면 SQL Editor에서 직접.

grant usage on schema public to anon, authenticated;
grant select on public.rooms, public.participants, public.messages to anon, authenticated;
grant insert on public.participants, public.messages to anon, authenticated;

-- 4) Realtime --------------------------------------------------------
-- messages·participants 가 바뀌면 WebSocket 으로 즉시 전달됩니다.
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.participants;
exception when duplicate_object then null;
end $$;

-- RLS 를 켠 테이블의 Realtime 은 구독자 권한으로 행을 검사합니다.
-- (Supabase Realtime 은 anon 키 + RLS 조합을 지원합니다. 안 되면 SETUP.md 문제 해결 4번 참고)

-- 5) 확인용 (선택) ---------------------------------------------------
-- select * from public.create_room('바오바오 단톡방', 'my-room-key-123');
-- select id, title, created_at from public.rooms;
-- select table_name from information_schema.tables where table_schema = 'public';
