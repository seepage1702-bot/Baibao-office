"""gpt_agent.py 판정 로직 단위 테스트 — 네트워크 없이 실행된다.

    python3 -m unittest discover -s tests -v
"""

import importlib.util
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPEC = importlib.util.spec_from_file_location(
    "gpt_agent", os.path.join(ROOT, ".github", "scripts", "gpt_agent.py")
)
agent = importlib.util.module_from_spec(SPEC)
sys.modules["gpt_agent"] = agent
SPEC.loader.exec_module(agent)

OWNER = "seepage1702-bot"


def make_issue(**over):
    issue = {
        "number": 12,
        "state": "open",
        "title": "[테스트] GPT 자동 협업 종단간 검증",
        "body": "라운드 1 시작",
        "user": {"login": OWNER},
        "labels": [{"name": "approved"}],
    }
    issue.update(over)
    return issue


def make_comment(cid, body, login=OWNER):
    return {"id": cid, "body": body, "user": {"login": login}, "created_at": "2026-11-30T17:00:00Z"}


def call_block(**over):
    block = {
        "status": "진행중",
        "next_actor": "gpt",
        "round": 1,
        "max_rounds": 3,
        "outputs": ["테스트 호출"],
        "next": "라운드 2 의견",
    }
    block.update(over)
    return "```json\n" + __import__("json").dumps(block, ensure_ascii=False) + "\n```"


class ParseTests(unittest.TestCase):
    def test_last_json_block_wins(self):
        body = (
            "👑 1호·대장\n\n첫 블록\n```json\n{\"status\": \"진행중\", \"next_actor\": \"muse\"}\n```\n"
            "정정 블록\n```json\n{\"status\": \"진행중\", \"next_actor\": \"gpt\", \"round\": 1}\n```\n"
        )
        payload = agent.parse_last_json(body)
        self.assertEqual(payload["next_actor"], "gpt")

    def test_json_without_fence(self):
        body = "끝으로 { \"status\": \"진행중\", \"next_actor\": \"gpt\", \"round\": 2 }"
        self.assertEqual(agent.parse_last_json(body)["next_actor"], "gpt")

    def test_trailing_comma_tolerated(self):
        body = '```json\n{"next_actor": "gpt", "round": 1,}\n```'
        self.assertEqual(agent.parse_last_json(body)["next_actor"], "gpt")

    def test_no_json(self):
        self.assertIsNone(agent.parse_last_json("그냥 댓글입니다"))

    def test_real_issue3_style_without_next_actor(self):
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

    def test_next_actor_not_gpt_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(next_actor="baobab"))])

    def test_done_status_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(status="완료"))])

    def test_round_limit_skipped(self):
        with self.assertRaises(agent.Skip):
            self.evaluate(comments=[make_comment(1, call_block(round=3, max_rounds=3))])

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
        block = agent.finalize_json({"next_actor": "claude"}, self.decision(1))
        self.assertEqual(block["next_actor"], "baobab")

    def test_baobabao_alias(self):
        self.assertEqual(agent.finalize_json({"next_actor": "baobabao"}, self.decision(1))["next_actor"], "baobab")

    def test_outputs_string_normalized(self):
        block = agent.finalize_json({"outputs": "한 건"}, self.decision(1))
        self.assertEqual(block["outputs"], ["한 건"])


class ComposeTests(unittest.TestCase):
    def test_header_json_and_marker(self):
        decision = agent.Decision(ok=True, issue=make_issue(), round=1, max_rounds=3, comment_id=7001)
        block = agent.finalize_json({"next_actor": "baobab", "outputs": ["의견"], "next": "재검산"}, decision)
        body = agent.compose_comment("본문입니다.\n\n```json\n{}\n```", decision, block, 7001)
        self.assertTrue(body.startswith("🤖 챗GPT · 진행중"))
        self.assertIn("```json", body)
        self.assertIn(agent.MARKER.format(cid=7001), body)
        self.assertNotIn("{}\n```\n<!--", body)  # 모델이 붙인 빈 블록은 본문에서 제거

    def test_pii_scrubbed(self):
        decision = agent.Decision(ok=True, issue=make_issue(), round=1, max_rounds=3, comment_id=1)
        block = agent.finalize_json({"next_actor": "owner"}, decision)
        body = agent.compose_comment("연락은 010-1234-5678, 메일 a.b@c.com 로", decision, block, 1)
        self.assertNotIn("010-1234-5678", body)
        self.assertNotIn("a.b@c.com", body)

    def test_api_key_never_echoed(self):
        os.environ["OPENAI_API_KEY"] = "sk-test-abcdefghijklmnop"
        try:
            decision = agent.Decision(ok=True, issue=make_issue(), round=1, max_rounds=3, comment_id=1)
            block = agent.finalize_json({"next_actor": "owner"}, decision)
            body = agent.compose_comment("키 sk-test-abcdefghijklmnop 노출?", decision, block, 1)
            self.assertNotIn("sk-test-abcdefghijklmnop", body)
        finally:
            os.environ.pop("OPENAI_API_KEY", None)


if __name__ == "__main__":
    unittest.main()
