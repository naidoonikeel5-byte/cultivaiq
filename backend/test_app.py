from contextlib import asynccontextmanager
import sqlite3
import tempfile
import unittest
from pathlib import Path

from httpx import ASGITransport, AsyncClient

from backend.app import create_app


@asynccontextmanager
async def test_client(database):
    app = create_app(database)
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client


class IdentityTests(unittest.IsolatedAsyncioTestCase):
    async def test_registration_sessions_and_organisation_isolation(self):
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / "identity.db"
            credentials = {"email": "owner@example.org", "password": "example passphrase one"}
            async with test_client(database) as client:
                self.assertEqual((await client.get("/api/organisations")).status_code, 401)
                invalid = await client.post("/api/login", json={**credentials, "password": "too-short"})
                self.assertEqual(invalid.status_code, 422)
                self.assertNotIn("too-short", invalid.text)
                registration = await client.post("/api/register", json={**credentials, "organisation": " North Farm "})
                self.assertEqual(registration.status_code, 201)
                token = registration.json()["access_token"]
                owner = {"Authorization": f"Bearer {token}"}
                farms = (await client.get("/api/organisations", headers=owner)).json()
                self.assertEqual(len(farms), 1)
                self.assertEqual((farms[0]["name"], farms[0]["role"]), ("North Farm", "owner"))
                path = f"/api/organisations/{farms[0]['id']}"
                self.assertEqual((await client.get(path, headers=owner)).json(), farms[0])

                other = await client.post("/api/register", json={
                    **credentials, "email": "other@example.org", "organisation": "South Farm",
                })
                second = {"Authorization": f"Bearer {other.json()['access_token']}"}
                self.assertEqual((await client.get(path, headers=second)).status_code, 404)
                self.assertEqual(len((await client.get("/api/organisations", headers=second)).json()), 1)
                self.assertEqual((await client.post("/api/register", json={
                    **credentials, "email": "OWNER@example.org", "organisation": "Duplicate",
                })).status_code, 409)
                self.assertEqual((await client.post("/api/login", json={
                    **credentials, "password": "incorrect passphrase",
                })).status_code, 401)
                self.assertEqual((await client.post("/api/logout", headers=owner)).status_code, 204)
                self.assertEqual((await client.get(path, headers=owner)).status_code, 401)

            async with test_client(database) as client:
                login = await client.post("/api/login", json=credentials)
                self.assertEqual(login.status_code, 200)
                self.assertEqual(login.headers["Cache-Control"], "no-store")
                renewed = {"Authorization": f"Bearer {login.json()['access_token']}"}
                self.assertEqual((await client.get(path, headers=renewed)).status_code, 200)
                with sqlite3.connect(database) as db:
                    db.execute("UPDATE sessions SET expires_at = 0")
                self.assertEqual((await client.get(path, headers=renewed)).status_code, 401)
