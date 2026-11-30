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

    def test_max_rounds_capped_at_three(self):
        d = self.evaluate(comments=[make_comment(1, call_block(round=1, max_rounds=9))])
        self.assertEqual(d.max_rounds, 3)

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
        url, _, _ = agent.build_request("안녕", "AIzaTESTKEY0123456789abcdefghijklmn")
        self.assertEqual(
            url,
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        )

    def test_key_only_in_header(self):
        key = "AIzaTESTKEY0123456789abcdefghijklmn"
        url, body, headers = agent.build_request("안녕", key)
        self.assertNotIn(key, url)
        self.assertNotIn(key, body.decode())
        self.assertEqual(headers["x-goog-api-key"], key)

    def test_generation_config_limits(self):
        payload = agent.gemini_payload("안녕")
        config = payload["generationConfig"]
        self.assertEqual(config["maxOutputTokens"], 1200)
        self.assertEqual(config["temperature"], 0.4)
        self.assertEqual(config["thinkingConfig"], {"thinkingBudget": 0})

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


if __name__ == "__main__":
    unittest.main()
