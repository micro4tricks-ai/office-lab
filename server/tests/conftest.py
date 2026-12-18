import pytest

from app import limits
from app.config import settings


@pytest.fixture(autouse=True)
def _own_data_dir(tmp_path, monkeypatch):
    """Each test gets an empty store (daily counters, saved limits) and fresh limits."""
    monkeypatch.setattr(settings, "data_dir", tmp_path / "data")
    limits.reset()
    yield
    limits.reset()
