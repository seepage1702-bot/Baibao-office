# 📎 참조 구현 (교체 후보)

2026-11-30 브리프(`🤖 ChatGPT GitHub Actions 합류 및 실전 검증`)로 만든 **원본 구현**입니다.
현재 main에서 실제로 도는 것은 `.github/scripts/gpt_agent.py` (별도 구현)이며, 이 폴더는
**테스트로 검증된 교체 후보**로 남겨 둡니다.

## 무엇이 다른가

| 항목 | 이 참조 구현 | 지금 main의 구현 |
|---|---|---|
| 10분 스캔 | approved + 작성자 이슈를 **검색해** 호출 탐지 (본문 호출·누락 이벤트도 잡음) | `data/calls.json`의 `to:gpt` open 호출만 봄 |
| 실패 시 상태 | idle로 복구 + 실패 표시 | `rest`로 복구 (2026-11-30 수정 반영) |
| OpenAI 오류 | 401/429를 문구로 구분 | `code=... type=...` 그대로 노출 |
| 개인정보 | 게시 직전 전화·메일 마스킹 | 없음 |
| 모델 값 | `gpt-4o-mini` / `max_tokens 1200` / `temperature 0.4` | `gpt-4o-mini` / 1500 / 0.7 |
| 첫 줄 | `🤖 챗GPT · 진행중` / `완료` | `🤖 챗GPT · 라운드 N` |
| 중복 차단 | 댓글 표식 + `lastHandledCommentId` 이중 | 댓글 표식 + 위치 비교 |
| 테스트 | 23개 (`python3 -m unittest discover -s drafts/reference`) | 없음 |

## 교체 방법 (되돌리기 쉬움)

```bash
cp drafts/reference/gpt_agent.py .github/scripts/gpt_agent.py
git add .github/scripts/gpt_agent.py
git commit -m "feat(gpt): 참조 구현으로 교체 (스캔·마스킹·오류 구분)"
git push origin main
```

- 워크플로우(`.github/workflows/gpt-agent.yml`)는 **그대로 호환**됩니다:
  `GITHUB_REPOSITORY`·`GITHUB_EVENT_PATH`는 Actions 기본 환경변수라 별도 설정이 필요 없습니다.
- `schedule` 이벤트에서는 자동으로 `--mode scan`으로 동작합니다.
- 되돌리려면 같은 방법으로 이전 커밋에서 `.github/scripts/gpt_agent.py`를 꺼내 덮으면 됩니다.

## 검증 기록

- `python3 -m unittest discover -s drafts/reference` → **23 tests OK**
- 라이브 이슈 dry-run: `#11` 호출 감지(라운드 1/3), `#9`(next_actor=owner)·`#3`(next_actor 없음) 정확히 skip
