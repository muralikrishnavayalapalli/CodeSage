"""Provider calls: no secrets in logs, and a working fallback chain."""

import pytest
import requests

from app.agent import llm_client as module

MESSAGES = [{"role": "user", "content": "hi"}]
FAKE_KEY = "fake-gemini-key-for-tests"


class FakeResponse:
    def __init__(self, url, status=200, body=None):
        self.url, self.status_code, self._body = url, status, body

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(
                f"{self.status_code} Client Error for url: {self.url}", response=self
            )

    def json(self):
        return self._body


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(module.settings, "gemini_api_key", FAKE_KEY)
    monkeypatch.setattr(module.time, "sleep", lambda seconds: None)
    return module.LLMClient()


def test_gemini_key_is_sent_as_a_header(client, monkeypatch):
    seen = {}

    def post(url, **kwargs):
        seen.update(kwargs, url=url)
        return FakeResponse(url, body={"candidates": [{"content": {"parts": [{"text": "ok"}]}}]})

    monkeypatch.setattr(module.requests, "post", post)
    assert client._call_gemini(MESSAGES, 0.2) == "ok"
    assert FAKE_KEY not in seen["url"]
    assert seen["headers"]["x-goog-api-key"] == FAKE_KEY


def test_logs_contain_the_status_but_no_address_or_key(client, monkeypatch, capsys):
    monkeypatch.setattr(module.requests, "post", lambda url, **kwargs: FakeResponse(url, status=403))
    with pytest.raises(RuntimeError):
        client.chat(MESSAGES)
    log = capsys.readouterr().out
    assert "gemini failed: HTTP 403" in log
    assert FAKE_KEY not in log and "https://" not in log
