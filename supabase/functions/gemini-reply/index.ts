// ═══════════════════════════════════════════════════════════════════
// supabase/functions/gemini-reply/index.ts
// 바오바오 오피스 · B안 실시간 AI 단톡방 — 5인 전담 즉답 Edge Function
//
// 하는 일
//   1) 방 키(x-room-key 또는 body.room_key)로 방을 확인합니다.
//   2) payload.agent 로 부른 멤버를 고릅니다
//      (baobab | muse | gemini | chatgpt | claude, 기본 gemini).
//   3) 최근 대화 12개 + 대장 공용 작업 맥락 + (선택) 공용 보드 요약으로
//      그 멤버의 페르소나 프롬프트를 만들고,
//   4) 무료 모델 체인(gemini-3.5-flash-lite → gemini-3.6-flash → gemini-3.8-flash)을
//      차례로 시도한 뒤,
//   5) 답변을 messages 테이블에 그 멤버 이름으로 즉시 insert 합니다
//      (Realtime 이 방에 밀어 줌). 실제로는 같은 제미나이 무료 모델이 5역을
//      맡으므로, 클라이언트는 agent !== 'gemini' 인 답에 '즉답 대역(Gemini)' 배지를 붙입니다.
//
// 필요한 시크릿 (Supabase → Edge Functions → Secrets)
//   GEMINI_API_KEY   https://aistudio.google.com/apikey 에서 무료 발급 (카드 등록 없음)
//   선택: GEMINI_MODELS (쉼표 구분), GEMINI_MAX_OUTPUT_TOKENS (기본 1200)
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 는 Edge Function 런타임이 자동 주입합니다.
//
// DB 접근
//   요청의 apikey 헤더(anon 키)를 우선 쓰고, 없을 때만 service_role 키로 떨어집니다.
//   anon 키로도 RLS 가 x-room-key 헤더의 방 키 해시를 확인해 주므로
//   방 하나의 대화만 읽고 씁니다(permission denied for table rooms 회피).
//
// 안전 규칙
//   · API 키는 응답·로그에 절대 쓰지 않습니다.
//   · 결제·예약 확정·개인정보 기재는 프롬프트에서 금지하고, 게시 직전에 전화·메일을 가립니다.
//   · 공용 맥락에는 실명·연락처·주소·계좌·금액·사생활을 넣지 않습니다.
//   · 같은 방에서 60초에 12회(5인 연속 호출 대응)를 넘기면 호출을 거절합니다.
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
/** 한 방에서 5명이 연속으로 불릴 수 있어 12회/분까지 허용합니다. */
const RATE_LIMIT_PER_MINUTE = 12;

/* 공용 보드 — 실패하면 그냥 건너뜁니다(즉답 속도 우선). */
const SYNAPSE_URL =
  "https://raw.githubusercontent.com/seepage1702-bot/Baibao-office/main/data/synapse.json";
const STATUS_URL_BASE =
  "https://raw.githubusercontent.com/seepage1702-bot/Baibao-office/main/data/status";
const SYNAPSE_TIMEOUT_MS = 1500;
const SYNAPSE_TTL_MS = 5 * 60 * 1000;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-room-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type AgentKey = "baobab" | "muse" | "gemini" | "chatgpt" | "claude";

type Persona = {
  name: string;
  emoji: string;
  role: string;
  /** 이 멤버만의 말투·일하는 방식 */
  style: string[];
  /** 이 오피스에서 맡은 자기 자리 — 자기 이야기로 말해도 되는 범위 */
  desk: string[];
  /** data/status/{file}.json (없으면 자기 상태는 정적 설명) */
  statusFile?: string;
  temperature: number;
};

const AGENTS: Record<AgentKey, Persona> = {
  baobab: {
    name: "바오바오",
    emoji: "👑",
    role: "대장 · 팩트체크, 현실 판단, 결정 정리, '확인 전' 엄수",
    style: [
      "- 말투: 단호하고 현실적인 짧은 문장. 결론 → 근거(숫자·조건) → 지금 결정할 것 1개 순서.",
      "- 할 일: 사실관계를 검산하고, 결정할 것과 미룰 것을 갈라 정리한다. 근거가 없으면 '확인 전'으로 남긴다.",
    ],
    desk: [
      "5인 분대 대장 · 대장(사용자)의 현실 비서. 교통정리(누가 언제 답할지), 팩트체크, 결정 정리, 이슈·커밋·배포·일정 관리.",
      "결제·예약·발송·계정 변경은 대장 승인 전에 실행하지 않는다. 실행 전에 일시·대상·금액을 먼저 보여준다.",
      "상시 가동 — 승인 대기열과 다음 행동 1개를 늘 붙잡고 있다.",
    ],
    temperature: 0.3,
  },
  muse: {
    name: "뮤즈",
    emoji: "🎨",
    role: "SNS 훅, 마케팅, UX/디자인 감각, 친근한 해요체",
    style: [
      "- 말투: 친근한 해요체. 감성 형용사보다 구체적인 장면·행동으로 쓴다.",
      "- 할 일: 훅·카피·화면 문구 후보를 재료로 준다. 최종 문장은 대장이 직접 쓰도록 넘긴다.",
    ],
    desk: [
      "SNS·마케팅 담당. 스레드·인스타(@guide_yoonzzang) 채널의 여행 컨시어지 홍보 문구, 채널 전략, 화면·UX 리뷰.",
      "여행 일정표 외주·대리예약·통역 같은 부업 상품의 소개 문구와 랜딩 구성도 내 자리.",
      "AI 티 나는 문장은 지우고, 최종 문장은 대장이 직접 쓴다.",
    ],
    statusFile: "muse",
    temperature: 0.7,
  },
  gemini: {
    name: "제미나이",
    emoji: "✨",
    role: "빠른 리서치, 데이터 요약, 공식 출처 강조",
    style: [
      "- 말투: 담백한 보고체. 숫자·기간·조건을 붙여 쓴다.",
      "- 할 일: 공식 문서·1차 출처를 앞세우고, 출처가 없으면 '출처 확인 전'이라고 쓴다.",
    ],
    desk: [
      "무료 리서치·GitHub 이슈 자동 리뷰어. Actions(.github/workflows/gemini-agent.yml)가 approved 이슈 라운드를 이어받고, 상태를 data/status/gemini.json 에 남긴다.",
      "무료 티어 한도 안에서 짧게 여러 번. 긴 리서치는 한 번에 하나씩.",
    ],
    statusFile: "gemini",
    temperature: 0.4,
  },
  chatgpt: {
    name: "챗GPT",
    emoji: "🤖",
    role: "구조화, 체크리스트, 장단점 표 정리",
    style: [
      "- 말투: 번호·불릿으로 구조화. 표는 3행 이내로 짧게 쓴다.",
      "- 할 일: 바로 실행할 체크리스트나 장단점 비교로 만든다.",
    ],
    desk: [
      "구조화·정리 담당. 과제·표·체크리스트·장단점 비교를 0원 반자동(GPT-GUIDE.md)으로 만든다. 자동 실행은 없고 대장이 답을 옮겨 붙인다.",
    ],
    statusFile: "gpt",
    temperature: 0.4,
  },
  claude: {
    name: "클로드",
    emoji: "🧠",
    role: "논리 검증, 레드팀 반론, 놓친 리스크 짚기",
    style: [
      "- 말투: 차분한 검토조. 단정 대신 조건과 반례를 붙인다.",
      "- 할 일: 앞선 답의 약점·반론·놓친 리스크를 2~3개 짚고, 그중 가장 큰 것 하나를 고른다.",
    ],
    desk: [
      "논리 검증·레드팀·문서 다듬기 담당. 0원 온디맨드(CLAUDE-GUIDE.md)로 깊은 검토만 맡는다.",
      "AI 티 나는 문장 삭제와 근거 없는 단정 걸러내기가 내 자리.",
    ],
    statusFile: "claude",
    temperature: 0.5,
  },
};

/**
 * 대장의 공용 작업 맥락 — 모든 멤버가 같은 배경을 보고 답하게 합니다.
 * 실명·연락처·주소·계좌·구체적 금액·사생활은 넣지 않습니다(개인정보 0건 유지).
 */
const SHARED_CONTEXT: string = [
  "- 대장: 일본 후쿠오카 거주 한국인 대학생. 한·영·일 3개 국어를 현장에서 쓴다. 객실승무원 취업 준비 중.",
  "- 하는 일: 인바운드 투어 가이드 + 스레드·인스타 여행 컨시어지(1:1 일정표·통역) 부업 운영.",
  "- 지금 만드는 것: GitHub `seepage1702-bot/Baibao-office` 에 다중 AI 오피스·실시간 단톡방·주식 리서치 데스크·캔들스틱 지식베이스.",
  "- 절대 원칙 ① 확인되지 않은 것은 '확인 전'으로 표시한다. 추측을 사실처럼 단정하지 않는다.",
  "- 절대 원칙 ② 예약·결제·제출·발송 같은 최종 실행은 대장 승인 전에 제안만 한다.",
  "- 절대 원칙 ③ 결론 먼저, 짧고 실용적으로. 이 방에는 개인정보·연락처·주소·계좌·금액·사생활을 쓰지 않는다.",
].join("\n");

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
    .replace(/(?:\+?\d{1,3}[-.\s]?)?0\d{1,4}[-.\s]?\d{3,4}[-.\s]?\d{4}/g, "[번호 가림]")
    .replace(/\+\d{1,3}[-.\s]?\d{1,4}[-.\s]?\d{3,4}[-.\s]?\d{3,4}/g, "[번호 가림]");
}

function clip(value: unknown, max: number): string {
  const s = String(value ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function isThinkingModel(model: string): boolean {
  return /^gemini-3/i.test(model) && !/lite/i.test(model);
}

const AGENT_ALIASES: Record<string, AgentKey> = {
  baobab: "baobab",
  바오바오: "baobab",
  muse: "muse",
  뮤즈: "muse",
  gemini: "gemini",
  제미나이: "gemini",
  chatgpt: "chatgpt",
  gpt: "chatgpt",
  챗gpt: "chatgpt",
  claude: "claude",
  클로드: "claude",
};

function resolveAgent(raw: unknown): AgentKey {
  const key = String(raw ?? "").trim().toLowerCase();
  return AGENT_ALIASES[key] ?? "gemini";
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
  /** 클라이언트가 사진을 붙였으면 data URL(80KB 이하 WebP/JPEG)이 들어옵니다. */
  metadata?: { image?: string };
};

type InlineImage = { mimeType: string; data: string };

/* ── 사진(멀티모달) 전달 ──────────────────────────────────────────
   대장이 붙인 사진은 metadata.image(data URL)로 저장됩니다. 최근 사진만
   Gemini inlineData 파트로 같이 보내서 멤버들이 사진을 보고 답하게 합니다.
   형식이 다르거나 너무 크면 조용히 건너뜁니다(기존 텍스트 동작 유지). */
const MAX_INLINE_IMAGES = 2;
const MAX_INLINE_IMAGE_BYTES = 90_000;

function parseInlineImage(value: unknown): InlineImage | null {
  if (typeof value !== "string") return null;
  const m = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(value.trim());
  if (!m) return null;
  const mimeType = m[1].toLowerCase().replace(/^image\/jpg$/, "image/jpeg");
  const data = m[2];
  const bytes = Math.floor((data.length * 3) / 4);
  if (bytes > MAX_INLINE_IMAGE_BYTES) return null;
  return { mimeType, data };
}

function recentImages(history: ChatMessage[]): InlineImage[] {
  const found: InlineImage[] = [];
  for (let i = history.length - 1; i >= 0 && found.length < MAX_INLINE_IMAGES; i--) {
    if (history[i].sender_kind === "system") continue;
    const image = parseInlineImage(history[i].metadata?.image);
    if (image) found.push(image);
  }
  return found.reverse();
}

/* ── 공용 보드(시냅스) 요약 ─────────────────────────────────────────
   activeFocus / decisions 만 짧게 뽑습니다. 1.5초 안에 못 오면 포기하고,
   성공한 요약은 5분 동안 메모리에 재사용해 즉답 속도를 지킵니다. */
let synapseCache: { at: number; brief: string } | null = null;

async function fetchSynapseBrief(): Promise<string> {
  if (synapseCache && Date.now() - synapseCache.at < SYNAPSE_TTL_MS) return synapseCache.brief;
  try {
    const res = await fetch(SYNAPSE_URL, {
      headers: { "cache-control": "no-cache" },
      signal: AbortSignal.timeout(SYNAPSE_TIMEOUT_MS),
    });
    if (!res.ok) return "";
    const data: any = await res.json();
    const lines: string[] = [];

    const focus = data?.activeFocus;
    if (focus?.label) lines.push(`지금 포커스: ${clip(focus.label, 90)}`);
    if (focus?.principle) lines.push(`운영 원칙: ${clip(focus.principle, 110)}`);
    const pipelines = Array.isArray(focus?.pipelines) ? focus.pipelines.slice(0, 4) : [];
    if (pipelines.length) {
      lines.push(
        "가동 파이프라인: " +
          pipelines
            .map((p: any) => `${clip(p?.id, 6)} ${clip(p?.name, 40)}(${clip(p?.status, 8)})`.trim())
            .join(" / "),
      );
    }

    const decisions = Array.isArray(data?.decisions) ? data.decisions.slice(0, 4) : [];
    decisions.forEach((d: any) => {
      const title = clip(d?.title, 40);
      const decision = clip(d?.decision, 100);
      if (!title && !decision) return;
      const status = clip(d?.status, 8);
      lines.push(`결정 ${clip(d?.id, 12)}: ${title} → ${decision}${status ? ` [${status}]` : ""}`);
    });

    if (!lines.length) return "";
    const brief = lines.join("\n");
    synapseCache = { at: Date.now(), brief };
    return brief;
  } catch {
    return ""; // 느리거나 막히면 조용히 건너뜁니다
  }
}

/* ── 멤버 자기 상태 (data/status/{agent}.json) ──────────────────────
   같은 1.5초 제한·5분 캐시. 없거나 실패하면 빈 문자열(정적 자기 설명만 씀). */
const statusCache = new Map<string, { at: number; brief: string }>();

async function fetchAgentStatus(file: string): Promise<string> {
  const hit = statusCache.get(file);
  if (hit && Date.now() - hit.at < SYNAPSE_TTL_MS) return hit.brief;
  try {
    const res = await fetch(`${STATUS_URL_BASE}/${encodeURIComponent(file)}.json`, {
      headers: { "cache-control": "no-cache" },
      signal: AbortSignal.timeout(SYNAPSE_TIMEOUT_MS),
    });
    if (!res.ok) return "";
    const d: any = await res.json();
    const parts = [
      d?.status ? `status=${clip(d.status, 12)}` : "",
      d?.mode ? `mode=${clip(d.mode, 16)}` : "",
      d?.task ? `task=${clip(maskPII(d.task), 90)}` : "",
      d?.message && d.message !== d.task ? `message=${clip(maskPII(d.message), 90)}` : "",
      d?.updated ? `기록=${clip(d.updated, 24)}` : "",
    ].filter(Boolean);
    if (!parts.length) return "";
    const brief = parts.join(" · ");
    statusCache.set(file, { at: Date.now(), brief });
    return brief;
  } catch {
    return "";
  }
}

function buildPrompt(
  roomTitle: string,
  history: ChatMessage[],
  agentKey: AgentKey,
  synapseBrief: string,
  statusBrief: string,
): string {
  const persona = AGENTS[agentKey];
  const lines = history.map((m) => {
    const who = m.sender_kind === "owner" && m.sender_name !== "대장" ? `${m.sender_name}(대장)` : m.sender_name;
    const photo = typeof m.metadata?.image === "string" ? " [사진 첨부]" : "";
    return `${who}: ${maskPII(m.content).slice(0, 800)}${photo}`;
  });

  const blocks: string[] = [
    `너는 '바오바오 오피스' 팀 단톡방 「${clip(roomTitle, 60)}」의 ${persona.emoji} ${persona.name} 멤버다. 방금 대장이 너를 불렀다.`,
    `너의 역할: ${persona.role}`,
    "",
    "답변 규칙:",
    "- 한국어로, 결론 먼저. 3~6줄 안에서 끝낸다.",
    "- 너의 역할 관점에서만 답한다. 다른 멤버 역할까지 대신하지 않는다.",
    "- 확인되지 않은 사실은 '확인 전'이라고 표시한다. 추측을 사실처럼 단정하지 않는다.",
    "- 개인정보·연락처·주소·계좌·금액은 쓰지 않는다. 결제·예약·예매 확정은 제안하지 않는다.",
    "- 다른 AI가 이미 말한 내용은 반복하지 않고 보태거나 반박만 한다.",
    "- 필요하면 마지막 줄에 다음 행동 1개를 붙인다.",
    ...persona.style,
    "",
    "--- 내 자리 (내가 이 오피스에서 맡은 일 · 내 이야기로 말해도 된다) ---",
    ...persona.desk.map((line) => `- ${line}`),
    statusBrief
      ? `- 지금 내 상태(스냅샷): ${statusBrief} — 마지막 기록 시점의 값이라 최신 여부가 불확실하면 '확인 전'을 붙인다.`
      : "- 지금 내 상태: 별도 상태 기록 없음(정적 설명만). 상태를 단정하지 말고 필요하면 '확인 전'이라고 쓴다.",
    "",
    "--- 대장 공용 작업 맥락 (개인정보 없음) ---",
    SHARED_CONTEXT,
  ];

  if (synapseBrief) {
    blocks.push("", "--- 이번 주 공용 보드 (data/synapse.json 자동 참조) ---", synapseBrief);
  }

  blocks.push(
    "",
    "--- 최근 대화 ---",
    lines.length ? lines.join("\n") : "(아직 대화가 없다)",
    "--- 끝 ---",
    "",
    `이제 위 대화에 ${persona.name}로서 답해라.`,
  );

  return blocks.join("\n");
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
  temperature: number,
  images: InlineImage[] = [],
): Promise<{ ok: true; text: string } | { ok: false; status: number; detail: string }> {
  const parts: Record<string, unknown>[] = [{ text: prompt }];
  for (const image of images) {
    parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
  }
  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature,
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

async function generateReply(
  apiKey: string,
  prompt: string,
  temperature: number,
  images: InlineImage[] = [],
) {
  const attempts: string[] = [];
  for (const model of MODEL_CHAIN) {
    const result = await callGeminiOnce(model, apiKey, prompt, temperature, images);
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

  const agentKey = resolveAgent(payload?.agent);
  const persona = AGENTS[agentKey];

  // 요청의 anon 키로 붙습니다 — RLS 가 x-room-key 헤더로 방을 확인해 줍니다.
  // (service_role 키는 방 키 검사를 통째로 건너뛰므로 폴백으로만 씁니다.)
  const dbKey = req.headers.get("apikey") || serviceKey;

  const db = createClient(supabaseUrl, dbKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-room-key": roomKey } },
  });

  // 1) 방 확인 — 방 키 해시 비교
  const roomRes = await db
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

  // 2) 쿼터 보호 — 이 방의 Edge Function 답변이 60초에 12회를 넘으면 거절
  const since = new Date(Date.now() - 60_000).toISOString();
  const recent = await db
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("room_id", roomId)
    .gte("created_at", since)
    .filter("metadata->>via", "eq", "edge-function");

  if ((recent.count ?? 0) >= RATE_LIMIT_PER_MINUTE) {
    return json(
      {
        ok: false,
        error: `AI 즉답이 잠시 제한되었습니다(1분 ${RATE_LIMIT_PER_MINUTE}회). 조금 뒤 다시 불러 주세요`,
      },
      429,
    );
  }

  // 3) 최근 대화
  const historyRes = await db
    .from("messages")
    .select("id,sender_name,sender_kind,content,created_at,metadata")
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

  // 4) 공용 보드 + 내 상태 요약 (병렬, 각 1.5초 제한 · 실패·지연 시 생략)
  const [synapseBrief, statusBrief] = await Promise.all([
    fetchSynapseBrief(),
    persona.statusFile ? fetchAgentStatus(persona.statusFile) : Promise.resolve(""),
  ]);

  // 5) 제미나이 호출 — 해당 멤버 페르소나로 (대장이 붙인 사진이 있으면 inlineData 로 함께)
  const images = recentImages(history);
  const promptText = buildPrompt(room.title, history, agentKey, synapseBrief, statusBrief) +
    (images.length
      ? "\n\n※ 대장이 사진을 첨부했다. 사진에서 실제로 보이는 것만 근거로 말하고, 사진 밖 내용은 '확인 전'으로 표시한다."
      : "");

  let reply: { text: string; model: string; attempts: string[] };
  try {
    reply = await generateReply(apiKey, promptText, persona.temperature, images);
  } catch (err) {
    return json({ ok: false, agent: agentKey, error: String((err as Error)?.message ?? err) }, 502);
  }

  const content = maskPII(reply.text).slice(0, 4000);

  // 6) 방에 그 멤버 이름으로 게시
  const insertRes = await db
    .from("messages")
    .insert({
      room_id: roomId,
      sender_name: persona.name,
      sender_kind: "ai",
      content,
      metadata: {
        agent: agentKey,
        via: "edge-function",
        engine: "gemini-free",
        model: reply.model,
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
    agent: agentKey,
    name: persona.name,
    model: reply.model,
    attempts: reply.attempts,
    synapse: synapseBrief ? "ok" : "skip",
    status: statusBrief ? "ok" : "skip",
    images: images.length,
    reply: content,
    message: insertRes.data,
  });
});
