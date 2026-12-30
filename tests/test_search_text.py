"""The search is already limited to one repository, so its name must not be searched."""

import pytest

from app.agent import nodes


@pytest.fixture
def rewrite(monkeypatch):
    prompts = []

    def start(reply, question="How does it notice that a token is too old?", repo="pallets/itsdangerous"):
        def chat(messages, **_):
            prompts.append(messages[0]["content"])
            return reply

        monkeypatch.setattr(nodes.llm_client, "chat", chat)
        return nodes.rewrite_query_node({"question": question, "repo_name": repo})["rewritten_question"]

    start.prompts = prompts
    return start


@pytest.mark.parametrize(
    "reply, expected",
    [
        ("pallets/itsdangerous token expiration check", "token expiration check"),
        ("token check in 'Pallets/ItsDangerous' code", "token check in code"),
        ("signing key derivation", "signing key derivation"),
        ("docs/pallets/itsdangerous-old/readme", "docs/pallets/itsdangerous-old/readme"),
    ],
)
def test_repository_name_is_removed(rewrite, reply, expected):
    assert rewrite(reply) == expected


def test_only_the_name_falls_back_to_the_question(rewrite):
    assert rewrite("pallets/itsdangerous", question="What is this?") == "What is this?"


def test_short_name_stays_because_it_can_be_a_normal_word(rewrite):
    assert rewrite("psf/requests how requests are retried", repo="psf/requests") == "how requests are retried"


def test_prompt_no_longer_asks_for_the_name(rewrite):
    rewrite("x")
    task = rewrite.prompts[0].split("Task:")[1]
    assert "pallets/itsdangerous" not in task
    assert "Do not write the repository name" in task


def test_overview_question_still_gets_the_repository_map(monkeypatch):
    searched = []
    monkeypatch.setattr(nodes, "kb_search", lambda query, **_: searched.append(query) or [])
    monkeypatch.setattr(nodes, "get_repo_map_chunk", lambda repo: {"file_path": "REPO_MAP"})
    state = {"question": "Give me a tour", "repo_name": "o/r", "rewritten_question": "architecture workflow pipeline overview"}
    assert nodes.retrieve_kb_node(state)["kb_results"] == [{"file_path": "REPO_MAP"}]
    assert searched == ["architecture workflow pipeline overview"]
