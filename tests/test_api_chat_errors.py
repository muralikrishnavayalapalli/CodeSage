"""The website needs to know why a chat failed. It must not get internal details."""

import pytest
from fastapi.testclient import TestClient

from app.agent.llm_client import ProvidersUnavailable
from app.api import routes
from app.config import settings


class LimitError(Exception):
    code = 429


@pytest.mark.parametrize("path", ["/chat", "/chat/debug"])
@pytest.mark.parametrize(
    "error, status, code",
    [
        (LimitError("quotaId: EmbedContentRequestsPerDayPerUserPerProjectPerModel-FreeTier"), 429, "EMBEDDING_DAILY_LIMIT"),
        (LimitError("quotaId: EmbedContentRequestsPerMinutePerUser"), 429, "EMBEDDING_MINUTE_LIMIT"),
        (ProvidersUnavailable("All LLM providers failed or rate-limited"), 503, "LLM_BUSY"),
        (ValueError("secret detail"), 500, "CHAT_FAILED"),
    ],
)
def test_chat_failure_has_a_reason_but_no_details(monkeypatch, path, error, status, code):
    monkeypatch.setattr(settings, "api_key", "k")

    def fail(_state):
        raise error

    monkeypatch.setattr(routes, "agent_graph", type("Graph", (), {"invoke": staticmethod(fail)}))
    response = TestClient(routes.app).post(path, json={"question": "q", "repo_name": "o/r"}, headers={"X-API-Key": "k"})
    assert (response.status_code, response.json()) == (status, {"detail": code})


def test_job_status_tells_how_many_tries_there_are(monkeypatch):
    monkeypatch.setattr(settings, "api_key", "k")
    job = {"job_id": "a", "repo_name": "o/r", "status": "queued", "stage": "Retry queued", "chunks_stored": None,
           "error": "limit", "attempts": 1, "max_attempts": 3, "created_at": 1.0, "started_at": None, "completed_at": 2.0}
    monkeypatch.setattr(routes.job_store, "get_job", lambda job_id: job)
    body = TestClient(routes.app).get("/ingest/status/a", headers={"X-API-Key": "k"}).json()
    assert (body["attempts"], body["max_attempts"]) == (1, 3)
