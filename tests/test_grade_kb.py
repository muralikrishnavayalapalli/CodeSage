"""The model grades the evidence. Rank-fusion scores say nothing about relevance."""

import pytest

from app.agent import nodes


def _result(score, file_path="app/main.py"):
    return {"score": score, "file_path": file_path, "start_line": 1, "end_line": 2, "content": "def run(): ..."}


@pytest.fixture
def model(monkeypatch):
    """A scripted grader. It counts the calls and returns the text in `reply`."""

    class Model:
        reply, prompts = "weak", []

        def chat(self, messages, **kwargs):
            self.prompts.append(messages[0]["content"])
            return self.reply

    fake = Model()
    fake.prompts = []
    monkeypatch.setattr(nodes, "llm_client", fake)
    return fake


@pytest.mark.parametrize("score", [0.1, 0.5, 1.0])
def test_no_score_decides_without_the_model(model, score):
    state = {"question": "banana weather zebra", "kb_results": [_result(score)]}
    assert nodes.grade_kb_node(state) == {"kb_grade": "weak"}
    model.reply = "good"
    assert nodes.grade_kb_node(state) == {"kb_grade": "good"}
    assert len(model.prompts) == 2
    assert "banana weather zebra" in model.prompts[0] and "app/main.py:1-2" in model.prompts[0]


def test_no_results_are_weak_without_a_model_call(model):
    assert nodes.grade_kb_node({"question": "q", "kb_results": []}) == {"kb_grade": "weak"}
    assert model.prompts == []


@pytest.mark.parametrize(
    "reply, grade",
    [("Good.", "good"), ("**good**\n", "good"), ('"weak"', "weak"), ("not good", "weak"), ("", "weak")],
)
def test_reply_of_the_grader_is_read_carefully(model, reply, grade):
    model.reply = reply
    assert nodes.grade_kb_node({"question": "q", "kb_results": [_result(0.5)]}) == {"kb_grade": grade}
