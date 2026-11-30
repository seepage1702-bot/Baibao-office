// ═══════════════════════════════════════════════════════════════════
// supabase/functions/gemini-reply/index.ts
// 바오바오 오피스 · B안 실시간 AI 단톡방 — 제미나이 즉시 응답 Edge Function
//
// 하는 일
//   1) 방 키(x-room-key 또는 body.room_key)로 방을 확인합니다.
//   2) 최근 대화 12개를 읽어 프롬프트를 만들고,
//   3) 무료 모델 체인(gemini-3.5-flash-lite → gemini-3.6-flash → gemini-3.8-flash)을
//      차례로 시도한 뒤,
//   4) 답변을 messages 테이블에 즉시 insert 합니다 (Realtime 이 방에 밀어 줌).
//
// 필요한 시크릿 (Supabase → Edge Functions → Secrets)
//   GEMINI_API_KEY   https://aistudio.google.com/apikey 에서 무료 발급 (카드 등록 없음)
//   선택: GEMINI_MODELS (쉼표 구분), GEMINI_MAX_OUTPUT_TOKENS (기본 1200)
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 는 Edge Function 런타임이 자동 주입합니다.
//
// 안전 규칙
//   · API 키는 응답·로그에 절대 쓰지 않습니다.
//   · 결제·예약 확정·개인정보 기재는 프롬프트에서 금지하고, 게시 직전에 전화·메일을 가립니다.
//   · 같은 방에서 60초에 3회를 넘기면 호출을 거절합니다(무한 루프·쿼터 보호).
// ═══════════════════════════════════════════════════════════════════

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
};

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash"];

const MODEL_CHAIN: string[] = (Deno.env.get("GEMINI_MODELS") ?? DEFAULT_MODELS.join(","))
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const MAX_OUTPUT_TOKENS = Number(Deno.env.get("GEMINI_MAX_OUTPUT_TOKENS") ?? "1200");
const HISTORY_LIMIT = 12;
const RATE_LIMIT_PER_MINUTE = 3;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-room-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** 전화번호·이메일만 최소한으로 가립니다 (대화 내용은 그대로 둡니다). */
function maskPII(text: string): string {
  return String(text ?? "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[메일 가림]")
    .replace(/(?:\+?\d{1,3}[-.\s]?)?0\d{1,4}[-.\s]?\d{3,4}[-.\s]?\d{4}/g, "[번호 가림]");
}

function isThinkingModel(model: string): boolean {
  return /^gemini-3/i.test(model) && !/lite/i.test(model);
}

type Room = {
  id: string;
  title: string;
  room_key_hash: string;
  leader_agent: string;
  ai_only_when_mentioned: boolean;
};

type ChatMessage = {
  id: string;
  sender_name: string;
  sender_kind: string;
  content: string;
  created_at: string;
};

function buildPrompt(roomTitle: string, history: ChatMessage[]): string {
  const lines = history.map((m) => {
    const who = m.sender_kind === "owner" ? `${m.sender_name}(대장)` : m.sender_name;
    return `${who}: ${maskPII(m.content).slice(0, 800)}`;
  });

  return [
    `너는 '바오바오 오피스' 팀 단톡방 「${roomTitle}」의 ✨ 제미나이 멤버다. 방금 대장이 너를 불렀다.`,
    "",
    "답변 규칙:",
    "- 한국어로, 결론 먼저. 3~6줄 안에서 끝낸다.",
    "- 확인되지 않은 사실은 '확인 전'이라고 표시한다. 추측을 사실처럼 단정하지 않는다.",
    "- 개인정보·연락처·주소는 쓰지 않는다. 결제·예약·예매 확정은 제안하지 않는다.",
    "- 다른 AI가 이미 말한 내용은 반복하지 않고 보태거나 반박만 한다.",
    "- 필요하면 마지막 줄에 다음 행동 1개를 붙인다.",
    "",
    "--- 최근 대화 ---",
    lines.length ? lines.join("\n") : "(아직 대화가 없다)",
    "--- 끝 ---",
    "",
    "이제 위 대화에 제미나이로서 답해라.",
  ].join("\n");
}

function extractText(payload: any): string {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p: any) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
}

async function callGeminiOnce(
  model: string,
  apiKey: string,
  prompt: string,
): Promise<{ ok: true; text: string } | { ok: false; status: number; detail: string }> {
  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
    },
  };

  if (isThinkingModel(model)) {
    (body.generationConfig as Record<string, unknown>).thinkingConfig = { thinkingLevel: "low" };
  }

  const send = async (payload: Record<string, unknown>) => {
    const res = await fetch(`${GEMINI_ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    return { res, parsed, text };
  };

  try {
    let { res, parsed, text } = await send(body);

    // thinkingConfig 를 모르는 모델이면 400 이 온다 → 설정 없이 한 번 더
    if (res.status === 400 && isThinkingModel(model)) {
      const fallbackBody = JSON.parse(JSON.stringify(body));
      delete (fallbackBody.generationConfig as Record<string, unknown>).thinkingConfig;
      const retry = await send(fallbackBody);
      res = retry.res;
      parsed = retry.parsed;
      text = retry.text;
    }

    if (!res.ok) {
      return { ok: false, status: res.status, detail: text.slice(0, 300) };
    }

    const out = extractText(parsed);
    if (!out) {
      const reason = parsed?.candidates?.[0]?.finishReason ?? "빈 응답";
      return { ok: false, status: 204, detail: String(reason) };
    }
    return { ok: true, text: out };
  } catch (err) {
    return { ok: false, status: 0, detail: String((err as Error)?.message ?? err).slice(0, 300) };
  }
}

async function generateReply(apiKey: string, prompt: string) {
  const attempts: string[] = [];
  for (const model of MODEL_CHAIN) {
    const result = await callGeminiOnce(model, apiKey, prompt);
    if (result.ok) {
      return { text: result.text, model, attempts };
    }
    attempts.push(`${model}→${result.status || "network"}`);
    // 401/403 은 키·권한 문제라 다른 모델로도 같다
    if (result.status === 401 || result.status === 403) {
      throw new Error(`제미나이 키가 거부되었습니다 (${result.status}) — GEMINI_API_KEY 시크릿을 확인하세요`);
    }
  }
  throw new Error(`모든 모델이 응답하지 않았습니다 (${attempts.join(", ")})`);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return json({ ok: false, error: "POST 만 받습니다" }, 405);
  }

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    return json({ ok: false, error: "GEMINI_API_KEY 시크릿이 없습니다 — SETUP.md 3단계" }, 500);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return json({ ok: false, error: "Supabase 런타임 환경변수가 없습니다" }, 500);
  }

  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "JSON 본문이 필요합니다" }, 400);
  }

  const roomId = String(payload?.room_id ?? "").trim();
  const roomKey = String(payload?.room_key ?? req.headers.get("x-room-key") ?? "").trim();
  if (!roomId || !roomKey) {
    return json({ ok: false, error: "room_id 와 room_key 가 필요합니다" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1) 방 확인 — 방 키 해시 비교
  const roomRes = await admin
    .from("rooms")
    .select("id,title,room_key_hash,leader_agent,ai_only_when_mentioned")
    .eq("id", roomId)
    .maybeSingle<Room>();

  if (roomRes.error) {
    return json({ ok: false, error: `방 조회 실패: ${roomRes.error.message}` }, 500);
  }
  if (!roomRes.data) {
    return json({ ok: false, error: "방을 찾지 못했습니다" }, 404);
  }
  const room = roomRes.data;
  const keyHash = await sha256Hex(roomKey);
  if (keyHash !== room.room_key_hash) {
    return json({ ok: false, error: "방 키가 맞지 않습니다" }, 403);
  }

  // 2) 쿼터 보호 — 60초에 3회 제한
  const since = new Date(Date.now() - 60_000).toISOString();
  const recent = await admin
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("room_id", roomId)
    .gte("created_at", since)
    .filter("metadata->>agent", "eq", "gemini");

  if ((recent.count ?? 0) >= RATE_LIMIT_PER_MINUTE) {
    return json({ ok: false, error: "제미나이 호출이 잠시 제한되었습니다(1분 3회). 조금 뒤 다시 불러 주세요" }, 429);
  }

  // 3) 최근 대화
  const historyRes = await admin
    .from("messages")
    .select("id,sender_name,sender_kind,content,created_at")
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);

  if (historyRes.error) {
    return json({ ok: false, error: `대화 조회 실패: ${historyRes.error.message}` }, 500);
  }
  const history = (historyRes.data ?? []).slice().reverse() as ChatMessage[];
  if (!history.length) {
    return json({ ok: false, error: "대화가 아직 없습니다" }, 400);
  }

  // 4) 제미나이 호출
  let reply: { text: string; model: string; attempts: string[] };
  try {
    reply = await generateReply(apiKey, buildPrompt(room.title, history));
  } catch (err) {
    return json({ ok: false, error: String((err as Error)?.message ?? err) }, 502);
  }

  const content = maskPII(reply.text).slice(0, 4000);

  // 5) 방에 게시
  const insertRes = await admin
    .from("messages")
    .insert({
      room_id: roomId,
      sender_name: "제미나이",
      sender_kind: "ai",
      content,
      metadata: {
        agent: "gemini",
        model: reply.model,
        via: "edge-function",
        attempts: reply.attempts,
      },
    })
    .select()
    .single();

  if (insertRes.error) {
    return json({ ok: false, error: `게시 실패: ${insertRes.error.message}` }, 500);
  }

  return json({
    ok: true,
    model: reply.model,
    attempts: reply.attempts,
    reply: content,
    message: insertRes.data,
  });
});
