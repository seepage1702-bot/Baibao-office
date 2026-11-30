# 🤖 gpt-agent 설치 안내 (2단계)

> **왜 손으로 한 번 넣어야 하나요?**
> 이 저장소에 연결된 GitHub App(바오바오가 쓰는 토큰)에는 `workflows` 권한이 없습니다.
> 그래서 `.github/workflows/*.yml` 파일은 **API·git push·Contents API 셋 다 403**으로 거부됩니다(2026-11-30 확인).
> 나머지 파일(실행 스크립트 `gpt_agent.py`, 문서, 상태 파일, 대시보드)은 이미 다 올라가 있습니다.
> 아래 2단계만 사람 손으로 끝내면 GPT 자동 협업이 켜집니다.

준비된 파일

| 파일 | 상태 |
|------|------|
| `.github/scripts/gpt_agent.py` | ✅ 저장소에 있음 (실행 스크립트) |
| `drafts/gpt-agent.yml` | ⏳ 워크플로우 원본 — 아래 1단계에서 옮겨 넣기 |
| `tests/test_gpt_agent.py` | ✅ 저장소에 있음 (판정 로직 23개 테스트) |
| `data/status/gpt.json` | ✅ 저장소에 있음 (대시보드 LIVE 카드) |

---

## 1단계 — 워크플로우 파일 넣기 (1분)

### 방법 A. GitHub 웹에서 그대로 만들기 (권장, 가장 쉬움)

1. https://github.com/seepage1702-bot/Baibao-office/new/main/.github/workflows 접속
2. 파일 이름: `gpt-agent.yml`
3. 본문에 `drafts/gpt-agent.yml` 내용을 **전부 복사해 붙여넣기**
   - 원본: https://github.com/seepage1702-bot/Baibao-office/blob/main/drafts/gpt-agent.yml
   - 또는 저장소에서 `drafts/gpt-agent.yml` → `Raw` → 전체 선택 복사
4. **Commit changes** → Commit directly to the `main` branch

### 방법 B. PC 터미널에서 (git 권한이 있는 경우)

```bash
git clone https://github.com/seepage1702-bot/Baibao-office.git
cd Baibao-office
mkdir -p .github/workflows
cp drafts/gpt-agent.yml .github/workflows/gpt-agent.yml
git add .github/workflows/gpt-agent.yml
git commit -m "feat(gpt): ChatGPT Actions 자동 협업 워크플로우 추가"
git push origin main
```

> 확인: https://github.com/seepage1702-bot/Baibao-office/actions 에 `gpt-agent` 가 보이면 성공.

---

## 2단계 — OpenAI 키를 저장소 시크릿에 넣기 (1분)

1. https://github.com/seepage1702-bot/Baibao-office/settings/secrets/actions 접속
2. **New repository secret**
3. Name: `OPENAI_API_KEY`
4. Secret: 본인 OpenAI API 키(`sk-...`)
5. **Add secret**

> 비용: 모델 `gpt-4o-mini`, `max_tokens 1200`, 응답 1회당 대략 1~3엔 수준입니다.
> 상한을 더 조이고 싶으면 Settings → Secrets and variables → **Variables** 에
> `GPT_MODEL`(예: `gpt-4.1-mini`), `GPT_MAX_TOKENS`(예: `800`)를 추가하면 됩니다.

---

## 3단계 — 바로 검증하기 (선택)

1. https://github.com/seepage1702-bot/Baibao-office/actions/workflows/gpt-agent.yml
2. **Run workflow** → `issue_number` 에 테스트 이슈 번호 입력 → Run
3. 30초 안에 이슈에 `🤖 챗GPT · 진행중` 댓글이 달리면 성공
4. 상태 파일 자동 갱신 확인: https://seepage1702-bot.github.io/Baibao-office/data/status/gpt.json

---

## 이 워크플로우를 넣으면 생기는 일

- 소유자(`seepage1702-bot`)가 쓴 **approved 라벨이 붙은 열린 이슈**에서만 움직입니다.
- 이슈 본문/댓글 맨 끝 JSON 이 `"next_actor": "gpt"` 일 때만 답합니다.
- 답글은 `🤖 챗GPT · 진행중` 으로 시작하고, 끝에 표준 JSON 블록 +
  `<!-- gpt-agent:<댓글ID> -->` 표식이 붙습니다(중복 응답 차단용).
- 3라운드 상한에 닿으면 자동으로 `next_actor: owner` / `done` 으로 닫습니다.
- 결제·예약 확정·개인정보 기재는 시스템 프롬프트와 후처리(전화번호·메일 마스킹)로 막습니다.
- 10분마다 크론 스캔이 돌지만, 호출 대상이 없으면 **OpenAI를 부르지 않고** 끝납니다.

## 되돌리기

`.github/workflows/gpt-agent.yml` 파일을 지우면 즉시 멈춥니다.
시크릿은 Settings → Secrets 에서 `OPENAI_API_KEY` 삭제.

## 한계 (정직하게)

- GitHub App 토큰에는 `workflows` 권한이 없어, **이 파일은 바오바오가 직접 push할 수 없습니다.**
  위 1단계를 사람이 한 번 해주셔야 합니다.
- 실행 스크립트는 언제든 바오바오가 고칠 수 있습니다(권한 있음).
