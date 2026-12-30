"""The user has a repository open, so a question is about it unless it clearly is not."""

import json
from pathlib import Path

import pytest

from app.agent import nodes


@pytest.fixture
def route(monkeypatch):
    sent = []

    def start(reply, question="Can a guest cancel an order?"):
        monkeypatch.setattr(nodes.llm_client, "chat", lambda messages, **_: sent.append(messages[0]["content"]) or reply)
        return nodes.router_node({"question": question, "repo_name": "o/shop"})["route"]

    start.sent = sent
    return start


def test_prompt_makes_the_repository_the_default(route):
    route("kb")
    prompt = route.sent[0]
    assert "even if it does not mention code" in prompt
    assert "If you are not sure, reply kb" in prompt
    assert "o/shop" in prompt and "Can a guest cancel an order?" in prompt


def test_prompt_explains_that_it_means_the_project(route):
    """Without this line, questions such as "Where does it ...?" were answered without any search."""
    route("kb")
    assert 'Words such as "it", "this", "here" or "I" point to this project.' in route.sent[0]


@pytest.mark.parametrize("reply, expected", [("web", "web"), ("Direct\n", "direct"), ("maybe kb?", "kb")])
def test_other_routes_still_work(route, reply, expected):
    assert route(reply) == expected


def test_prompt_does_not_contain_evaluation_questions():
    """Otherwise the evaluation would only show that the model can copy."""
    lines = (Path(__file__).parents[1] / "eval" / "dataset.jsonl").read_text(encoding="utf-8").splitlines()
    prompt = nodes.ROUTER_PROMPT.lower()
    for question in (json.loads(line)["question"] for line in lines[1:]):
        assert question.lower().rstrip("?") not in prompt
    for topic in ("hash table", "weather", "redis", "pay for"):
        assert topic not in prompt
