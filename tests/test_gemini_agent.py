"""gemini_agent.py 판정·요청 로직 단위 테스트 — 네트워크 없이 실행된다.

    python3 -m unittest discover -s tests -v
"""

import importlib.util
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SPEC = importlib.util.spec_from_file_location(
    "gemini_agent", os.path.join(HERE, "..", ".github", "scripts", "gemini_agent.py")
)
agent = importlib.util.module_from_spec(SPEC)
sys.modules["gemini_agent"] = agent
SPEC.loader.exec_module(agent)

OWNER = "seepage1702-bot"


def make_issue(**over):
    issue = {
        "number": 20,
        "state": "open",
        "title": "[테스트] 제미나이 자동 협업 검증",
        "body": "라운드 1 시작",
        "user": {"login": OWNER},
        "labels": [{"name": "approved"}],
    }
    issue.update(over)
    return issue


def make_comment(cid, body, login=OWNER):
    return {"id": cid, "body": body, "user": {"login": login}, "created_at": "2026-11-30T18:00:00Z"}


def call_block(**over):
    block = {
        "status": "진행중",
        "next_actor": "gemini",
        "round": 1,
        "max_rounds": 3,
        "outputs": ["테스트 호출"],
        "next": "라운드 2 의견",
    }
    block.update(over)
    return "```json\n" + json.dumps(block, ensure_ascii=False) + "\n```"


class ParseTests(unittest.TestCase):
    def test_last_json_block_wins(self):
        body = (
            "첫 블록\n```json\n{\"status\": \"진행중\", \"next_actor\": \"muse\"}\n```\n"
            "정정 블록\n```json\n{\"status\": \"진행중\", \"next_actor\": \"gemini\", \"round\": 1}\n```\n"
        )
        self.assertEqual(agent.parse_last_json(body)["next_actor"], "gemini")

    def test_json_without_fence(self):
        body = "끝으로 { \"status\": \"진행중\", \"next_actor\": \"gemini\", \"round\": 2 }"
        self.assertEqual(agent.parse_last_json(body)["next_actor"], "gemini")

    def test_trailing_comma_tolerated(self):
        body = '```json\n{"next_actor": "gemini", "round": 1,}\n```'
        self.assertEqual(agent.parse_last_json(body)["next_actor"], "gemini")

    def test_no_json(self):
        self.assertIsNone(agent.parse_last_json("그냥 댓글입니다"))

    def test_real_style_without_next_actor(self):
        body = '```json\n{ "status": "진행중", "outputs": ["표"], "next": "대장 최종 픽" }\n```'
        self.assertNotIn("next_actor", agent.parse_last_json(body))


class EvaluateTests(unittest.TestCase):
    def evaluate(self, issue=None, comments=None, status=None):
        return agent.evaluate(issue or make_issue(), comments or [], status or {})

    def test_happy_path(self):
        d = self.evaluate(comments=[make_comment(7001, call_block())])
        self.assertTrue(d.ok)
        self.assertEqual(d.round, 1)
        self.assertEqual(d.comment_id, 7001)

    def test_closed_issue_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(make_issue(state="closed"), [make_comment(1, call_block())])

    def test_foreign_author_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(make_issue(user={"login": "random-stranger"}), [make_comment(1, call_block())])

    def test_missing_approved_label_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(make_issue(labels=[{"name": "지시"}]), [make_comment(1, call_block())])

    def test_next_actor_not_gemini_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(next_actor="baobab"))])

    def test_other_member_call_skipped(self):
        for actor in ("muse", "claude", "gpt", "owner", "done"):
            with self.assertRaises(agent.Skip):
                self.evaluate(comments=[make_comment(1, call_block(next_actor=actor))])

    def test_google_alias_accepted(self):
        d = self.evaluate(comments=[make_comment(1, call_block(next_actor="google"))])
        self.assertTrue(d.ok)

    def test_done_status_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(status="완료"))])

    def test_hold_status_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(status="보류"))])

    def test_round_limit_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(round=3, max_rounds=3))])

    def test_max_rounds_capped_at_hard_limit(self):
        # 라이브 작업 상한 15 — 15를 넘는 값은 15로 잡는다
        d = self.evaluate(comments=[make_comment(1, call_block(round=1, max_rounds=99))])
        self.assertEqual(d.max_rounds, 15)

    def test_live_work_round_nine_allowed(self):
        # 라이브 작업(max_rounds: 15)은 9라운드도 그대로 존중한다
        d = self.evaluate(comments=[make_comment(1, call_block(round=9, max_rounds=15))])
        self.assertEqual((d.round, d.max_rounds), (9, 15))

    def test_live_work_run_limit_still_skips_at_cap(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(round=15, max_rounds=15))])

    def test_duplicate_comment_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(7001, call_block())], status={"handledCommentIds": ["7001"]})

    def test_own_comment_marker_skipped(self):
        body = call_block() + "\n" + agent.MARKER.format(cid=7001)
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(7001, body)])

    def test_no_comments_uses_issue_body(self):
        issue = make_issue(body="본문 호출\n" + call_block())
        d = self.evaluate(issue, [])
        self.assertTrue(d.ok)
        self.assertIsNone(d.comment_id)

    def test_foreign_comment_cannot_wake_agent(self):
        """외부인이 approved 이슈에 호출 JSON을 달아도 실행하지 않는다."""
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(9001, call_block(), login="passerby")])


class FinalizeTests(unittest.TestCase):
    def decision(self, rnd=1, max_rounds=3):
        return agent.Decision(ok=True, issue=make_issue(), round=rnd, max_rounds=max_rounds)

    def test_round_increments(self):
        block = agent.finalize_json({"next_actor": "baobab", "status": "진행중"}, self.decision(1))
        self.assertEqual(block["round"], 2)
        self.assertEqual(block["next_actor"], "baobab")

    def test_limit_forces_owner(self):
        block = agent.finalize_json({"next_actor": "baobab", "status": "진행중"}, self.decision(2))
        self.assertEqual(block["round"], 3)
        self.assertEqual(block["next_actor"], "owner")
        self.assertEqual(block["status"], "완료")

    def test_unknown_actor_falls_back(self):
        block = agent.finalize_json({"next_actor": "nobody"}, self.decision(1))
        self.assertEqual(block["next_actor"], "baobab")

    def test_self_actor_never_returned(self):
        block = agent.finalize_json({"next_actor": "gemini"}, self.decision(1))
        self.assertNotEqual(block["next_actor"], "gemini")

    def test_member_actors_preserved(self):
        for actor in ("muse", "claude", "gpt"):
            self.assertEqual(agent.finalize_json({"next_actor": actor}, self.decision(1))["next_actor"], actor)

    def test_baobabao_alias(self):
        self.assertEqual(agent.finalize_json({"next_actor": "baobabao"}, self.decision(1))["next_actor"], "baobab")

    def test_outputs_string_normalized(self):
        block = agent.finalize_json({"outputs": "한 건"}, self.decision(1))
        self.assertEqual(block["outputs"], ["한 건"])

    def test_bad_status_normalized(self):
        block = agent.finalize_json({"status": "이상함"}, self.decision(1))
        self.assertIn(block["status"], {"진행중", "완료", "보류"})


class ComposeTests(unittest.TestCase):
    def decision(self, comment_id=7001):
        return agent.Decision(ok=True, issue=make_issue(), round=1, max_rounds=3, comment_id=comment_id)

    def test_header_json_and_marker(self):
        decision = self.decision()
        block = agent.finalize_json({"next_actor": "baobab", "outputs": ["의견"], "next": "재검산"}, decision)
        body = agent.compose_comment("본문입니다.\n\n```json\n{}\n```", decision, block, 7001)
        self.assertTrue(body.startswith("✨ 제미나이 · "))
        self.assertIn("```json", body)
        self.assertIn(agent.MARKER.format(cid=7001), body)
        self.assertNotIn("{}\n```\n<!--", body)  # 모델이 붙인 빈 블록은 본문에서 제거

    def test_empty_body_placeholder(self):
        decision = self.decision()
        block = agent.finalize_json({"next_actor": "owner"}, decision)
        body = agent.compose_comment("```json\n{}\n```", decision, block, 7001)
        self.assertIn("판정 블록만", body)

    def test_pii_scrubbed(self):
        decision = self.decision()
        block = agent.finalize_json({"next_actor": "owner"}, decision)
        body = agent.compose_comment("연락은 010-1234-5678, 메일 a.b@c.com 로", decision, block, 1)
        self.assertNotIn("010-1234-5678", body)
        self.assertNotIn("a.b@c.com", body)

    def test_model_name_footer_recorded(self):
        decision = self.decision()
        block = agent.finalize_json({"next_actor": "baobab"}, decision)
        body = agent.compose_comment("본문", decision, block, 7001, model="gemini-3.6-flash")
        self.assertIn("모델: `gemini-3.6-flash`", body)
        self.assertTrue(body.rstrip().endswith(agent.MARKER.format(cid=7001)))

    def test_model_footer_absent_when_unknown(self):
        decision = self.decision()
        block = agent.finalize_json({"next_actor": "baobab"}, decision)
        self.assertNotIn("모델:", agent.compose_comment("본문", decision, block, 7001))

    def test_api_key_never_echoed(self):
        os.environ["GEMINI_API_KEY"] = "AIzaTESTKEY0123456789abcdefghijklmn"
        try:
            decision = self.decision()
            block = agent.finalize_json({"next_actor": "owner"}, decision)
            body = agent.compose_comment("키 AIzaTESTKEY0123456789abcdefghijklmn 노출?", decision, block, 1)
            self.assertNotIn("AIzaTESTKEY0123456789abcdefghijklmn", body)
        finally:
            os.environ.pop("GEMINI_API_KEY", None)


class RequestTests(unittest.TestCase):
    def test_request_url_is_generate_content(self):
        url, _, _ = agent.build_request(
            "안녕", "AIzaTESTKEY0123456789abcdefghijklmn", model="gemini-3.8-flash"
        )
        self.assertEqual(
            url,
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
        )

    def test_default_model_is_current_free_tier(self):
        """2.5-flash 는 deprecated·신규 프로젝트 불가 — 기본값이 3.8-flash 여야 한다."""
        self.assertEqual(agent.MODEL, "gemini-3.8-flash")

    def test_key_only_in_header(self):
        key = "AIzaTESTKEY0123456789abcdefghijklmn"
        url, body, headers = agent.build_request("안녕", key)
        self.assertNotIn(key, url)
        self.assertNotIn(key, body.decode())
        self.assertEqual(headers["x-goog-api-key"], key)

    def test_key_only_in_header_for_every_fallback_model(self):
        key = "AIzaTESTKEY0123456789abcdefghijklmn"
        for model in agent.model_chain():
            url, body, headers = agent.build_request("안녕", key, model=model)
            self.assertNotIn(key, url, model)
            self.assertNotIn(key, body.decode(), model)
            self.assertEqual(headers["x-goog-api-key"], key, model)

    def test_generation_config_limits(self):
        payload = agent.gemini_payload("안녕")
        config = payload["generationConfig"]
        self.assertEqual(config["maxOutputTokens"], 4096)
        self.assertEqual(config["temperature"], 0.4)
        # Gemini 3+ 는 thinkingLevel. thinkingBudget 은 deprecated → 보내지 않는다.
        self.assertEqual(config["thinkingConfig"], {"thinkingLevel": "low"})

    def test_thinking_config_skipped_for_other_models(self):
        payload = agent.gemini_payload("안녕", model="gemini-2.0-flash")
        self.assertNotIn("thinkingConfig", payload["generationConfig"])

    def test_system_prompt_included(self):
        payload = agent.gemini_payload("안녕")
        self.assertIn("제미나이", payload["system_instruction"]["parts"][0]["text"])

    def test_extract_text_joins_parts(self):
        payload = {"candidates": [{"content": {"parts": [{"text": "가"}, {"text": "나"}]}}]}
        self.assertEqual(agent.extract_text(payload), "가나")

    def test_extract_text_empty_raises(self):
        with self.assertRaises(agent.Fatal):
            agent.extract_text({"candidates": [{"content": {"parts": []}, "finishReason": "MAX_TOKENS"}]})

    def test_extract_text_blocked_raises(self):
        with self.assertRaises(agent.Fatal):
            agent.extract_text({"promptFeedback": {"blockReason": "SAFETY"}})


class ModelChainTests(unittest.TestCase):
    """1순위 + 무료 티어 폴백 목록 구성."""

    def setUp(self):
        os.environ.pop("GEMINI_FALLBACK_MODELS", None)

    def tearDown(self):
        os.environ.pop("GEMINI_FALLBACK_MODELS", None)

    def test_configured_model_first(self):
        self.assertEqual(agent.model_chain("gemini-3.8-flash")[0], "gemini-3.8-flash")
        self.assertEqual(agent.model_chain()[0], agent.MODEL)

    def test_deprecated_models_not_in_chain(self):
        chain = agent.model_chain()
        for deprecated in ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-pro", "gemini-3.1-pro-preview"):
            self.assertNotIn(deprecated, chain)

    def test_chain_has_enough_fallbacks(self):
        self.assertGreaterEqual(len(agent.model_chain()), 3)

    def test_duplicates_removed(self):
        chain = agent.model_chain("gemini-3.6-flash")
        self.assertEqual(chain.count("gemini-3.6-flash"), 1)
        self.assertEqual(chain[0], "gemini-3.6-flash")

    def test_env_override(self):
        os.environ["GEMINI_FALLBACK_MODELS"] = "a-model, b-model ,,"
        self.assertEqual(agent.model_chain("top-model"), ["top-model", "a-model", "b-model"])


class ThinkingBudgetTests(unittest.TestCase):
    """thinking 모델이 maxOutputTokens 를 다 먹고 빈 응답을 내지 않게."""

    def test_thinking_model_detected(self):
        for model in ("gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-4-hydrogen"):
            self.assertTrue(agent.is_thinking_model(model), model)
        for model in ("gemini-2.5-flash", "gemini-2.5-flash-lite", "text-embedding-004"):
            self.assertFalse(agent.is_thinking_model(model), model)

    def test_budget_floor_for_thinking_models(self):
        self.assertEqual(agent.output_token_budget("gemini-3.8-flash", 1200), agent.THINKING_TOKEN_FLOOR)
        self.assertEqual(agent.output_token_budget("gemini-2.5-flash", 1200), 1200)

    def test_budget_capped(self):
        self.assertLessEqual(agent.output_token_budget("gemini-3.8-flash", 10 ** 6), agent.MAX_OUTPUT_RETRY_TOKENS)

    def test_thinking_level_for_gemini3(self):
        config = agent.gemini_payload("안녕", model="gemini-3.8-flash")["generationConfig"]
        self.assertEqual(config["thinkingConfig"], {"thinkingLevel": "low"})

    def test_thinking_budget_zero_for_2_5_flash(self):
        config = agent.gemini_payload("안녕", model="gemini-2.5-flash")["generationConfig"]
        self.assertEqual(config["thinkingConfig"], {"thinkingBudget": 0})

    def test_no_thinking_config_for_lite_and_pro(self):
        for model in ("gemini-2.5-flash-lite", "gemini-2.5-pro"):
            self.assertNotIn("thinkingConfig", agent.gemini_payload("안녕", model=model)["generationConfig"])

    def test_thinking_can_be_disabled(self):
        payload = agent.gemini_payload("안녕", model="gemini-3.8-flash", thinking=False)
        self.assertNotIn("thinkingConfig", payload["generationConfig"])


class FallbackCallTests(unittest.TestCase):
    """503·429·404 폴백, 401/403 즉시 실패, 400 thinking 재시도, MAX_TOKENS 증량."""

    FIRST = "gemini-3.8-flash"
    SECOND = "gemini-3.6-flash"

    def setUp(self):
        self._saved = agent.generate_once
        os.environ["GEMINI_API_KEY"] = "AIzaTESTKEY0123456789abcdefghijklmn"
        self.calls: list[tuple] = []

    def tearDown(self):
        agent.generate_once = self._saved
        os.environ.pop("GEMINI_API_KEY", None)

    def patch(self, behavior):
        def _fn(prompt, model, key, max_tokens=None, thinking=True):
            self.calls.append((model, max_tokens, thinking))
            action = behavior.get(model)
            if action is None:
                raise agent.GeminiHTTPError(503, "high demand")
            if isinstance(action, Exception):
                raise action
            if callable(action):
                return action(model, max_tokens, thinking)
            return action

        agent.generate_once = _fn

    def test_503_falls_back_to_next_model(self):
        self.patch({self.FIRST: agent.GeminiHTTPError(503, "high demand"), self.SECOND: "본문"})
        text, model = agent.call_gemini("p", [self.FIRST, self.SECOND])
        self.assertEqual((text, model), ("본문", self.SECOND))
        self.assertEqual([c[0] for c in self.calls], [self.FIRST, self.SECOND])

    def test_all_fallback_status_codes_switch_model(self):
        for status in (404, 429, 500, 502, 503, 504, 0):
            self.calls.clear()
            self.patch({self.FIRST: agent.GeminiHTTPError(status, "x"), self.SECOND: "본문"})
            _, model = agent.call_gemini("p", [self.FIRST, self.SECOND])
            self.assertEqual(model, self.SECOND, status)

    def test_last_fallback_model_used(self):
        chain = [self.FIRST, "m2", "m3"]
        self.patch({self.FIRST: agent.GeminiHTTPError(503, "x"), "m2": agent.GeminiHTTPError(429, "q"), "m3": "본문"})
        _, model = agent.call_gemini("p", chain)
        self.assertEqual(model, "m3")

    def test_auth_error_does_not_fall_back(self):
        for status in (401, 403):
            self.calls.clear()
            self.patch({self.FIRST: agent.GeminiHTTPError(status, "denied"), self.SECOND: "본문"})
            with self.assertRaises(agent.Fatal):
                agent.call_gemini("p", [self.FIRST, self.SECOND])
            self.assertEqual([c[0] for c in self.calls], [self.FIRST], status)

    def test_thinking_config_rejected_retries_without_it(self):
        def action(model, budget, thinking):
            if thinking:
                raise agent.GeminiHTTPError(400, "thinkingConfig is not supported")
            return "본문"

        self.patch({self.FIRST: action})
        _, model = agent.call_gemini("p", [self.FIRST])
        self.assertEqual(model, self.FIRST)
        self.assertEqual(len(self.calls), 2)
        self.assertFalse(self.calls[1][2])

    def test_other_400_raises(self):
        self.patch({self.FIRST: agent.GeminiHTTPError(400, "bad request")})
        with self.assertRaises(agent.Fatal):
            agent.call_gemini("p", [self.FIRST])

    def test_max_tokens_empty_retries_with_bigger_budget(self):
        def action(model, budget, thinking):
            if budget <= agent.THINKING_TOKEN_FLOOR:
                raise agent.EmptyResponse("MAX_TOKENS", budget)
            return "본문"

        self.patch({self.FIRST: action})
        _, model = agent.call_gemini("p", [self.FIRST])
        self.assertEqual(model, self.FIRST)
        self.assertGreater(self.calls[1][1], self.calls[0][1])
        self.assertLessEqual(self.calls[1][1], agent.MAX_OUTPUT_RETRY_TOKENS)

    def test_persistent_empty_response_falls_back(self):
        def action(model, budget, thinking):
            raise agent.EmptyResponse("MAX_TOKENS", budget)

        self.patch({self.FIRST: action, self.SECOND: "본문"})
        _, model = agent.call_gemini("p", [self.FIRST, self.SECOND])
        self.assertEqual(model, self.SECOND)

    def test_all_models_fail_reports_chain(self):
        self.patch({})
        with self.assertRaises(agent.Fatal) as ctx:
            agent.call_gemini("p", [self.FIRST, self.SECOND])
        message = str(ctx.exception)
        self.assertIn(self.FIRST, message)
        self.assertIn(self.SECOND, message)

    def test_missing_key_raises(self):
        os.environ.pop("GEMINI_API_KEY", None)
        with self.assertRaises(agent.Fatal):
            agent.call_gemini("p", [self.FIRST])


class NetworkTimeoutTests(unittest.TestCase):
    """연결은 됐는데 본문 read 가 TimeoutError 로 끊기는 경우 — 체인 폴백 대상(상태 0)."""

    def test_read_timeout_becomes_fallback_status(self):
        class _Res:
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def read(self):
                raise TimeoutError("The read operation timed out")

        saved = agent.urllib.request.urlopen
        agent.urllib.request.urlopen = lambda *a, **k: _Res()
        try:
            with self.assertRaises(agent.GeminiHTTPError) as ctx:
                agent.generate_once("p", "gemini-3.8-flash", "AIzaTESTKEY0123456789abcdefghijklmn")
        finally:
            agent.urllib.request.urlopen = saved

        self.assertEqual(ctx.exception.status, 0)
        self.assertIn("타임아웃", ctx.exception.detail)


if __name__ == "__main__":
    unittest.main()