"""API smoke tests with an isolated fake database session."""
import pytest
from httpx import ASGITransport, AsyncClient

from app.db.session import get_db
from app.main import app


class _FakeResult:
    def scalar_one(self):
        return 0

    def scalar(self):
        return 0

    def scalars(self):
        return self

    def all(self):
        return []

    def first(self):
        return None


class _FakeSession:
    async def execute(self, *_args, **_kwargs):
        return _FakeResult()


async def _override_db():
    yield _FakeSession()


@pytest.fixture
def override_database():
    app.dependency_overrides[get_db] = _override_db
    yield
    app.dependency_overrides.pop(get_db, None)


@pytest.mark.anyio
async def test_health():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


@pytest.mark.anyio
async def test_list_devices_empty(override_database):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/devices")
    assert resp.status_code == 200
    assert resp.json() == {"total": 0, "page": 1, "per_page": 24, "items": []}


@pytest.mark.anyio
async def test_prices_and_trends_routes_are_registered():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        prices = await client.get("/prices")
        trends = await client.get("/trends")
    assert prices.status_code == 422
    assert trends.status_code == 422


@pytest.mark.anyio
async def test_admin_stats_route_is_registered(override_database):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/admin/stats")
    assert resp.status_code == 200
    assert resp.json() == {
        "brands": 0,
        "devices": 0,
        "retailers": 0,
        "prices": 0,
        "scrape_logs": 0,
    }
