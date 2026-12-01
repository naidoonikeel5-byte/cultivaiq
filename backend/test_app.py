from contextlib import asynccontextmanager
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from httpx import ASGITransport, AsyncClient

from backend.app import create_app
from backend.farmbrain import assess_farm_question


@asynccontextmanager
async def api_client(database):
    app = create_app(database)
    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client


class IdentityTests(unittest.IsolatedAsyncioTestCase):
    async def test_farmbrain_uses_tenant_readings_and_returns_traceable_rules(self):
        with tempfile.TemporaryDirectory() as directory:
            async with api_client(Path(directory) / "farmbrain.db") as client:
                async def register(email, name):
                    response = await client.post("/api/register", json={
                        "email": email, "password": "a strong passphrase 123", "organisation": name,
                    })
                    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
                    organisation_id = (await client.get("/api/organisations", headers=headers)).json()[0]["id"]
                    return headers, organisation_id

                owner, organisation_id = await register("farmbrain@example.org", "Tomato Farm")
                outsider, other_org = await register("farmbrain-outsider@example.org", "Other Farm")
                endpoint = f"/api/organisations/{organisation_id}/farmbrain/chat"
                self.assertEqual((await client.post(endpoint, headers=owner, json={"question":"What is happening?"})).status_code, 200)
                self.assertEqual((await client.post(endpoint, json={"question":"What is happening?"})).status_code, 401)
                self.assertEqual((await client.post(f"/api/organisations/{other_org}/farmbrain/chat", headers=outsider, json={"question":"What is happening?"})).json()["evidence"], [])
                await client.post(f"/api/organisations/{organisation_id}/readings", headers=owner, json={
                    "zone":"GH-01 North", "temperature":31.5, "humidity":70, "moisture":32,
                    "ec":2.2, "quality":"valid", "source":"simulated", "observed_at":"2026-12-01T10:00:00Z",
                })
                answer = await client.post(endpoint, headers=owner, json={"question":"What could be happening?"})
                self.assertEqual(answer.status_code, 200, answer.text)
                result = answer.json()
                self.assertEqual(result["mode"], "rules")
                self.assertIn("do not confirm a diagnosis", result["answer"])
                self.assertIn("GH-01 North", result["evidence"][0])
                self.assertTrue(result["actions"])
                self.assertIn("simulated", result["evidence"][0])
                self.assertEqual((await client.post(endpoint, headers=owner, json={"question":"x"})).status_code, 422)

    async def test_passports_are_tenant_scoped_and_events_are_append_only(self):
        with tempfile.TemporaryDirectory() as directory:
            async with api_client(Path(directory) / "identity.db") as client:
                async def register(email, organisation):
                    response = await client.post("/api/register", json={
                        "email": email, "password": "a strong passphrase 123", "organisation": organisation,
                    })
                    self.assertEqual(response.status_code, 201)
                    token = response.json()["access_token"]
                    headers = {"Authorization": f"Bearer {token}"}
                    farm = (await client.get("/api/organisations", headers=headers)).json()[0]
                    return headers, farm["id"]

                owner, organisation_id = await register("owner@example.org", "North Farm")
                other, _ = await register("other@example.org", "South Farm")
                record = {
                    "id": "DP-case-1", "case_id": "RT-case-1", "case_title": "Warm and dry zone",
                    "zone": "GH-01 North", "action": "Inspect substrate and verify probe reading",
                    "status": "Pending approval", "cost_zar": 0,
                    "context": {"evidence": ["simulated moisture reading"], "hypothesis": "Possible stress",
                                "ruleset": "demo-inspections-v1"},
                    "created_at": "2026-11-24T08:00:00Z",
                }
                created = await client.post(f"/api/organisations/{organisation_id}/passports",
                                            headers=owner, json=record)
                self.assertEqual(created.status_code, 201, created.text)
                self.assertEqual(created.json()["events"][0]["kind"], "created")
                self.assertIn("actor_id", created.json()["events"][0])
                self.assertEqual((await client.get(f"/api/organisations/{organisation_id}/passports",
                                                   headers=other)).status_code, 404)
                members_url = f"/api/organisations/{organisation_id}/members"
                added = await client.post(members_url, headers=owner, json={"email": "other@example.org", "role": "member"})
                self.assertEqual(added.status_code, 201, added.text)
                passport_url = f"/api/organisations/{organisation_id}/passports/DP-case-1/events"
                denied_approval = await client.post(passport_url, headers=other, json={
                    "kind": "approval", "status": "Approved", "at": "2026-11-24T08:01:00Z",
                    "idempotency_key": "member-approval-attempt",
                })
                self.assertEqual(denied_approval.status_code, 403)
                approved = await client.post(passport_url, headers=owner, json={
                    "kind": "approval", "status": "Approved", "at": "2026-11-24T08:01:00Z",
                    "idempotency_key": "approve-case-1",
                })
                self.assertEqual(approved.status_code, 201, approved.text)
                self.assertEqual(approved.json()["status"], "Approved")
                inspection = await client.post(passport_url, headers=owner, json={
                    "kind": "inspection", "actor": "Farm owner", "notes": "Checked probe and substrate.",
                    "at": "2026-11-24T08:03:00Z", "idempotency_key": "inspect-case-1",
                })
                self.assertEqual(inspection.status_code, 201, inspection.text)
                final = await client.post(passport_url, headers=owner, json={
                    "kind": "outcome", "assessment": "Inconclusive", "evidence": "No follow-up readings available.",
                    "at": "2026-11-24T08:04:00Z", "idempotency_key": "outcome-case-1",
                })
                self.assertEqual(final.status_code, 201, final.text)
                replay = await client.post(passport_url, headers=owner, json={
                    "kind": "outcome", "assessment": "Inconclusive", "evidence": "No follow-up readings available.",
                    "at": "2026-11-24T08:04:00Z", "idempotency_key": "outcome-case-1",
                })
                self.assertEqual(replay.status_code, 201)
                self.assertEqual(len(replay.json()["events"]), len(final.json()["events"]))
                events = final.json()["events"]
                self.assertEqual([event["kind"] for event in events],
                                 ["created", "approval", "inspection", "outcome"])
                self.assertEqual(events[-1]["assessment"], "Inconclusive")
                memory_url = f"/api/organisations/{organisation_id}/memory"
                memory = await client.get(memory_url, headers=owner)
                self.assertEqual(memory.status_code, 200)
                self.assertEqual(len(memory.json()), 1)
                self.assertEqual(memory.json()[0]["assessment"], "Inconclusive")
                self.assertEqual(memory.json()[0]["passport_id"], "DP-case-1")
                filtered = await client.get(memory_url, headers=owner, params={"assessment": "Inconclusive", "query": "follow-up"})
                self.assertEqual(len(filtered.json()), 1)
                no_match = await client.get(memory_url, headers=owner, params={"assessment": "Successful"})
                self.assertEqual(no_match.json(), [])
                page = await client.get(memory_url, headers=owner, params={"limit": 1, "offset": 0})
                self.assertEqual(len(page.json()), 1)
                second_page = await client.get(memory_url, headers=owner, params={"limit": 1, "offset": 1})
                self.assertEqual(second_page.json(), [])
                self.assertEqual((await client.get(memory_url, headers=other)).status_code, 200)
                invalid_filter = await client.get(memory_url, headers=owner, params={"assessment": "Maybe"})
                self.assertEqual(invalid_filter.status_code, 422)
                duplicate = await client.post(passport_url, headers=owner, json={
                    "kind": "outcome", "assessment": "Successful", "evidence": "later", "at": "2026-11-24T08:05:00Z",
                    "idempotency_key": "outcome-case-2",
                })
                self.assertEqual(duplicate.status_code, 409)
                unsupported = await client.post(
                    f"/api/organisations/{organisation_id}/passports", headers=owner,
                    json={**record, "id": "DP-unsafe", "action": "Start irrigation pump"},
                )
                self.assertEqual(unsupported.status_code, 422)
                invalid_time = await client.post(
                    f"/api/organisations/{organisation_id}/passports", headers=owner,
                    json={**record, "id": "DP-invalid-time", "created_at": "tomorrow"},
                )
                self.assertEqual(invalid_time.status_code, 422)
                forbidden = await client.post(
                    f"/api/organisations/{organisation_id}/passports/DP-case-1/events",
                    headers=other, json={"kind": "approval", "status": "Approved", "at": "2026-11-24T08:06:00Z",
                          "idempotency_key": "other-approve"},
                )
                self.assertEqual(forbidden.status_code, 403)

    async def test_additive_migration_preserves_existing_passport_events(self):
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / "old.sqlite3"
            with sqlite3.connect(database) as db:
                db.executescript("""
                    CREATE TABLE organisations (id TEXT PRIMARY KEY, name TEXT NOT NULL);
                    CREATE TABLE accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE,
                        password_hash BLOB NOT NULL, salt BLOB NOT NULL);
                    CREATE TABLE memberships (organisation_id TEXT NOT NULL REFERENCES organisations(id),
                        account_id TEXT NOT NULL REFERENCES accounts(id), role TEXT NOT NULL,
                        PRIMARY KEY (organisation_id, account_id));
                    CREATE TABLE sessions (digest TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id),
                        expires_at INTEGER NOT NULL);
                    CREATE TABLE passports (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisations(id),
                        case_id TEXT NOT NULL, case_title TEXT NOT NULL, zone TEXT NOT NULL, action TEXT NOT NULL,
                        status TEXT NOT NULL, cost_zar INTEGER NOT NULL, context TEXT NOT NULL, created_at TEXT NOT NULL);
                    CREATE TABLE passport_events (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL,
                        passport_id TEXT NOT NULL REFERENCES passports(id), event_type TEXT NOT NULL,
                        payload TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES accounts(id), created_at TEXT NOT NULL);
                    INSERT INTO organisations VALUES ('org-1', 'Farm');
                    INSERT INTO accounts VALUES ('account-1', 'owner@example.org', X'01', X'02');
                    INSERT INTO memberships VALUES ('org-1', 'account-1', 'owner');
                    INSERT INTO passports VALUES ('DP-1', 'org-1', 'RT-1', 'Signal', 'Zone',
                        'Inspect substrate and verify probe reading', 'Approved', 0, '{}', '2026-11-24T08:00:00+00:00');
                    INSERT INTO passport_events VALUES ('event-1', 'org-1', 'DP-1', 'created', '{}',
                        'account-1', '2026-11-24T08:00:00+00:00');
                """)
            async with api_client(database) as client:
                login = await client.post("/api/login", json={
                    "email": "owner@example.org", "password": "a strong passphrase 123",
                })
                self.assertEqual(login.status_code, 401)
                with sqlite3.connect(database) as db:
                    self.assertEqual(db.execute(
                        "SELECT id FROM passport_events WHERE passport_id = 'DP-1'"
                    ).fetchone()[0], "event-1")
                    self.assertEqual(db.execute(
                        "SELECT idempotency_key FROM passport_events WHERE id = 'event-1'"
                    ).fetchone()[0], "event-1")
                    self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 10)

    async def test_readings_and_investigations_are_validated_and_tenant_scoped(self):
        with tempfile.TemporaryDirectory() as directory:
            async with api_client(Path(directory) / "identity.db") as client:
                async def register(email, name):
                    response = await client.post("/api/register", json={
                        "email": email, "password": "a strong passphrase 123", "organisation": name,
                    })
                    token = response.json()["access_token"]
                    headers = {"Authorization": f"Bearer {token}"}
                    organisation_id = (await client.get("/api/organisations", headers=headers)).json()[0]["id"]
                    return headers, organisation_id

                owner, organisation_id = await register("sensor@example.org", "Research Farm")
                other, other_org = await register("other-sensor@example.org", "Other Farm")
                reading = {
                    "zone": "GH-01 North", "temperature": 31.2, "humidity": 75,
                    "moisture": 35, "ec": 2.2, "quality": "valid", "source": "simulated",
                    "observed_at": "2026-11-24T08:00:00Z",
                }
                saved = await client.post(
                    f"/api/organisations/{organisation_id}/readings", headers=owner, json=reading,
                )
                self.assertEqual(saved.status_code, 201, saved.text)
                self.assertTrue(saved.json()["actor_id"])
                listed = await client.get(f"/api/organisations/{organisation_id}/readings", headers=owner)
                self.assertEqual(len(listed.json()), 1)
                self.assertEqual(listed.json()[0]["zone"], reading["zone"])
                invalid = await client.post(
                    f"/api/organisations/{organisation_id}/readings", headers=owner,
                    json={**reading, "temperature": 999},
                )
                self.assertEqual(invalid.status_code, 422)
                self.assertEqual((await client.get(
                    f"/api/organisations/{other_org}/readings", headers=owner,
                )).status_code, 404)
                self.assertEqual((await client.get(
                    f"/api/organisations/{organisation_id}/readings", headers=other,
                )).status_code, 404)

                investigation = {
                    "id": "RT-case-1", "zone": "GH-01 North", "title": "Elevated heat and low moisture",
                    "severity": "High", "status": "Evidence review",
                    "evidence": ["Temperature 31.2°C (simulated sensor)", "Moisture 35% (simulated sensor)"],
                    "hypothesis": "Heat stress is plausible. Verify before intervention.",
                    "confidence": 62, "ruleset": "demo-tomato-rules-v1",
                    "created_at": "2026-11-24T08:01:00Z", "updated_at": "2026-11-24T08:01:00Z",
                }
                saved_case = await client.put(
                    f"/api/organisations/{organisation_id}/investigations/RT-case-1",
                    headers=owner, json=investigation,
                )
                self.assertEqual(saved_case.status_code, 200, saved_case.text)
                self.assertEqual(saved_case.json()["evidence"], investigation["evidence"])
                own_cases = await client.get(
                    f"/api/organisations/{organisation_id}/investigations", headers=owner,
                )
                self.assertEqual(len(own_cases.json()), 1)
                self.assertEqual((await client.get(
                    f"/api/organisations/{organisation_id}/investigations", headers=other,
                )).status_code, 404)
                mismatch = await client.put(
                    f"/api/organisations/{organisation_id}/investigations/RT-other",
                    headers=owner, json=investigation,
                )
                self.assertEqual(mismatch.status_code, 422)

    async def test_device_registry_is_tenant_scoped_and_never_connects_on_registration(self):
        with tempfile.TemporaryDirectory() as directory:
            async with api_client(Path(directory) / "devices.db") as client:
                async def register(email, name):
                    response = await client.post("/api/register", json={
                        "email": email, "password": "a strong passphrase 123", "organisation": name,
                    })
                    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
                    organisation_id = (await client.get("/api/organisations", headers=headers)).json()[0]["id"]
                    return headers, organisation_id

                owner, organisation_id = await register("devices@example.org", "Device Farm")
                other, other_org = await register("other-devices@example.org", "Other Farm")
                path = f"/api/organisations/{organisation_id}/devices"
                payload = {
                    "external_id": "GH1-PROBE-01", "name": "North probe", "device_type": "sensor",
                    "protocol": "mqtt", "zone": "GH-01 North",
                }
                created = await client.post(path, headers=owner, json=payload)
                self.assertEqual(created.status_code, 201, created.text)
                self.assertEqual(created.json()["status"], "setup_required")
                self.assertNotIn("credential", created.json())
                self.assertEqual((await client.get(path, headers=owner)).json()[0]["external_id"], "GH1-PROBE-01")
                self.assertEqual((await client.get(path, headers=other)).status_code, 404)
                self.assertEqual((await client.get(f"/api/organisations/{other_org}/devices", headers=owner)).status_code, 404)
                duplicate = await client.post(path, headers=owner, json=payload)
                self.assertEqual(duplicate.status_code, 409)
                unsupported = await client.post(path, headers=owner, json={**payload, "protocol": "bluetooth"})
                self.assertEqual(unsupported.status_code, 422)

    async def test_crop_profile_provenance_is_tenant_scoped_and_unreviewed(self):
        with tempfile.TemporaryDirectory() as directory:
            async with api_client(Path(directory) / "profiles.db") as client:
                async def register(email, name):
                    response = await client.post("/api/register", json={
                        "email": email, "password": "a strong passphrase 123", "organisation": name,
                    })
                    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
                    organisation_id = (await client.get("/api/organisations", headers=headers)).json()[0]["id"]
                    return headers, organisation_id

                owner, organisation_id = await register("profiles@example.org", "Tomato Farm")
                other, other_org = await register("other-profiles@example.org", "Other Farm")
                verifier, _ = await register("verifier@example.org", "Verifier Farm")
                path = f"/api/organisations/{organisation_id}/crop-profiles"
                members_path = f"/api/organisations/{organisation_id}/members"
                added_reviewer = await client.post(members_path, headers=owner, json={
                    "email": "other-profiles@example.org", "role": "agronomist",
                })
                self.assertEqual(added_reviewer.status_code, 201, added_reviewer.text)
                added_verifier = await client.post(members_path, headers=owner, json={
                    "email": "verifier@example.org", "role": "agronomist",
                })
                self.assertEqual(added_verifier.status_code, 201, added_verifier.text)
                self.assertEqual(len((await client.get(members_path, headers=owner)).json()), 3)
                self.assertEqual((await client.post(members_path, headers=other, json={
                    "email": "verifier@example.org", "role": "member",
                })).status_code, 403)
                self.assertEqual((await client.post(members_path, headers=owner, json={
                    "email": "unregistered@example.org", "role": "member",
                })).status_code, 404)
                owner_account = next(member["account_id"] for member in (await client.get(members_path, headers=owner)).json()
                                     if member["role"] == "owner")
                self.assertEqual((await client.put(f"{members_path}/{owner_account}/role", headers=owner, json={
                    "role": "manager",
                })).status_code, 409)
                self.assertEqual((await client.put(f"{members_path}/{added_reviewer.json()['account_id']}/role", headers=other, json={
                    "role": "member",
                })).status_code, 403)
                self.assertEqual((await client.put(f"{members_path}/{added_reviewer.json()['account_id']}/role", headers=owner, json={
                    "role": "manager",
                })).status_code, 200)
                self.assertEqual((await client.put(f"{members_path}/{added_reviewer.json()['account_id']}/role", headers=owner, json={
                    "role": "agronomist",
                })).status_code, 200)
                self.assertEqual((await client.put(f"{members_path}/{added_verifier.json()['account_id']}/role", headers=owner, json={
                    "role": "member",
                })).status_code, 200)
                member_payload = {"crop": "tomato", "variety": "Other cultivar", "growth_stage": "Flowering",
                    "growing_environment": "Hydroponic greenhouse", "thresholds": {}, "sources": [{"title":"Ref","publisher":"Pub","url":"https://example.org/ref","publication_date":"2026","licence":"reference","retrieved_at":"2026-11-24T09:00:00Z"}], "reviewer":"Not assigned"}
                denied_profile = await client.post(path, headers=verifier, json=member_payload)
                self.assertEqual(denied_profile.status_code, 403)
                self.assertEqual((await client.post(f"/api/organisations/{organisation_id}/devices", headers=verifier, json={
                    "external_id": "MEMBER-DEVICE", "name": "Member device", "device_type": "sensor",
                    "protocol": "simulated", "zone": "GH-01 North",
                })).status_code, 403)
                self.assertEqual((await client.put(f"{members_path}/{added_verifier.json()['account_id']}/role", headers=owner, json={
                    "role": "agronomist",
                })).status_code, 200)
                payload = {
                    "crop": "tomato", "variety": "Demo variety", "growth_stage": "Flowering",
                    "growing_environment": "Hydroponic greenhouse",
                    "thresholds": {"temperature_min_c": 18, "temperature_max_c": 28},
                    "sources": [{"title": "Reviewed grower reference", "publisher": "Farm agronomist",
                        "url": "https://example.org/guidance", "publication_date": "2026-01",
                        "licence": "Internal review", "retrieved_at": "2026-11-24T09:00:00Z"}],
                    "status": "draft", "reviewer": "Agronomist review pending",
                }
                created = await client.post(path, headers=owner, json=payload)
                self.assertEqual(created.status_code, 201, created.text)
                self.assertEqual(created.json()["status"], "draft")
                self.assertEqual(created.json()["sources"][0]["publisher"], "Farm agronomist")
                self.assertEqual((await client.get(path, headers=owner)).json()[0]["id"], created.json()["id"])
                review_path = f"{path}/{created.json()['id']}/reviews"
                upload_path = f"{path}/{created.json()['id']}/evidence"
                permission_file = await client.put(f"{upload_path}/permission", headers={**owner,"Content-Type":"application/pdf","X-File-Name":"..%2Fpermission.pdf"}, content=b"%PDF-1.7\nprivate permission evidence\n%%EOF\n")
                self.assertEqual(permission_file.status_code, 201, permission_file.text)
                self.assertEqual(permission_file.json()["original_filename"], "permission.pdf")
                qualification_file = await client.put(f"{upload_path}/qualification", headers={**other,"Content-Type":"application/pdf","X-File-Name":"qualification.pdf"}, content=b"%PDF-1.7\nprivate qualification evidence\n%%EOF\n")
                self.assertEqual(qualification_file.status_code, 201, qualification_file.text)
                verify_file = await client.put(f"{upload_path}/verification", headers={**verifier,"Content-Type":"application/pdf","X-File-Name":"check.pdf"}, content=b"%PDF-1.7\nprivate verifier evidence\n%%EOF\n")
                self.assertEqual(verify_file.status_code, 201, verify_file.text)
                self.assertEqual((await client.get(f"{upload_path}/{permission_file.json()['id']}", headers=owner)).headers["cache-control"], "private, no-store")
                download = await client.get(f"{upload_path}/{permission_file.json()['id']}", headers=owner)
                self.assertEqual(download.content, b"%PDF-1.7\nprivate permission evidence\n%%EOF\n")
                self.assertEqual((await client.put(f"{upload_path}/permission", headers={**owner,"Content-Type":"application/pdf","X-File-Name":"bad.pdf"}, content=b"not a pdf")).status_code, 422)
                self.assertEqual((await client.put(f"{upload_path}/permission", headers={**owner,"Content-Type":"text/plain","X-File-Name":"bad.pdf"}, content=b"x")).status_code, 415)
                self.assertEqual((await client.put(f"{upload_path}/permission", headers={**owner,"Content-Type":"application/pdf","X-File-Name":"large.pdf"}, content=b"%PDF-"+b"x"*(5*1024*1024))).status_code, 413)
                self.assertEqual((await client.get(f"/api/organisations/{other_org}/crop-profiles/{created.json()['id']}/evidence/{permission_file.json()['id']}", headers=other)).status_code, 404)
                member_account = added_verifier.json()['account_id']
                self.assertEqual((await client.put(f"{members_path}/{member_account}/role", headers=owner, json={"role":"member"})).status_code, 200)
                self.assertEqual((await client.put(f"{upload_path}/permission", headers={**verifier,"Content-Type":"application/pdf","X-File-Name":"denied.pdf"}, content=b"%PDF-1.7\n%%EOF")).status_code, 403)
                self.assertEqual((await client.put(f"{members_path}/{member_account}/role", headers=owner, json={"role":"agronomist"})).status_code, 200)
                review_payload = {
                    "outcome": "permission_claim_recorded",
                    "notes": "Permission record and qualification evidence supplied for internal review.",
                    "permission_evidence_reference": "legal-docs/permission-email-2026-11",
                    "qualification_claim": "Diploma in horticulture; greenhouse crop advisory experience",
                    "qualification_evidence_reference": "private-credentials/credential-doc-77",
                    "permission_evidence_file_id": permission_file.json()["id"],
                    "qualification_evidence_file_id": qualification_file.json()["id"],
                }
                rejected_qualification = await client.post(review_path, headers=owner, json=review_payload)
                self.assertEqual(rejected_qualification.status_code, 403)
                review = await client.post(review_path, headers=other, json=review_payload)
                self.assertEqual(review.status_code, 201, review.text)
                self.assertEqual(review.json()["reviewer_email"], "other-profiles@example.org")
                self.assertEqual(review.json()["reviewer_account_id"], added_reviewer.json()["account_id"])
                self.assertEqual(review.json()["permission_evidence_reference"], "legal-docs/permission-email-2026-11")
                self.assertEqual(review.json()["qualification_claim"], "Diploma in horticulture; greenhouse crop advisory experience")
                self.assertEqual(review.json()["qualification_evidence_reference"], "private-credentials/credential-doc-77")
                self.assertEqual(review.json()["permission_evidence_file_id"], permission_file.json()["id"])
                verification_path = f"{review_path}/{review.json()['id']}/qualification-verifications"
                verification = await client.post(verification_path, headers=verifier, json={
                    "outcome": "verified_by_org_member", "evidence_reference": "registrar-check/record-009",
                    "notes": "Second account recorded a check against the supplied credential record.",
                    "evidence_file_id": verify_file.json()["id"],
                })
                self.assertEqual(verification.status_code, 201, verification.text)
                self.assertEqual(verification.json()["reviewer_account_id"], added_reviewer.json()["account_id"])
                self.assertNotEqual(verification.json()["verifier_account_id"], verification.json()["reviewer_account_id"])
                self.assertEqual(verification.json()["verifier_email"], "verifier@example.org")
                self.assertEqual(verification.json()["evidence_file_id"], verify_file.json()["id"])
                self.assertEqual((await client.delete(f"{upload_path}/{permission_file.json()['id']}", headers=owner)).status_code, 409)
                profile_after_verification = (await client.get(path, headers=owner)).json()[0]
                self.assertEqual(profile_after_verification["reviews"][0]["verifications"], [verification.json()])
                self.assertEqual((await client.put(f"{members_path}/{added_verifier.json()['account_id']}/role", headers=owner, json={
                    "role": "member",
                })).status_code, 200)
                self.assertEqual((await client.get(path, headers=verifier)).json()[0]["reviews"], [])
                self.assertEqual((await client.post(verification_path, headers=other, json={
                    "outcome": "verified_by_org_member", "evidence_reference": "self-check/one",
                    "notes": "The same profile reviewer cannot verify their own qualification.",
                })).status_code, 409)
                self.assertEqual(profile_after_verification["reviews"][0]["id"], review.json()["id"])
                self.assertEqual((await client.post(review_path, json={
                    "outcome": "linked_reference", "notes": "Someone without a session tried this.",
                })).status_code, 401)
                self.assertEqual((await client.post(review_path, headers=owner, json={
                    "outcome": "approved", "notes": "This outcome is deliberately unsupported.",
                })).status_code, 422)
                self.assertEqual((await client.post(review_path, headers=owner, json={
                    "outcome": "permission_claim_recorded", "notes": "A permission claim without a reference.",
                })).status_code, 422)
                self.assertEqual((await client.post(review_path, headers=owner, json={
                    "outcome": "linked_reference", "notes": "Reject public evidence URLs.",
                    "permission_evidence_reference": "https://example.org/private-contract.pdf",
                })).status_code, 422)
                self.assertEqual((await client.post(
                    f"/api/organisations/{other_org}/crop-profiles/{created.json()['id']}/reviews",
                    headers=other, json={"outcome": "unsuitable", "notes": "Wrong organisation record."},
                )).status_code, 404)
                with sqlite3.connect(Path(directory) / "profiles.db") as db:
                    with self.assertRaises(sqlite3.IntegrityError):
                        db.execute("UPDATE crop_profile_reviews SET notes = 'changed' WHERE id = ?", (review.json()["id"],))
                    with self.assertRaises(sqlite3.IntegrityError):
                        db.execute("DELETE FROM crop_profile_reviews WHERE id = ?", (review.json()["id"],))
                    with self.assertRaises(sqlite3.IntegrityError):
                        db.execute("UPDATE crop_qualification_verifications SET notes = 'changed' WHERE id = ?", (verification.json()["id"],))
                    with self.assertRaises(sqlite3.IntegrityError):
                        db.execute("DELETE FROM crop_qualification_verifications WHERE id = ?", (verification.json()["id"],))
                    role_event = db.execute("SELECT id FROM membership_role_events LIMIT 1").fetchone()[0]
                    with self.assertRaises(sqlite3.IntegrityError):
                        db.execute("UPDATE membership_role_events SET new_role = 'member' WHERE id = ?", (role_event,))
                    with self.assertRaises(sqlite3.IntegrityError):
                        db.execute("DELETE FROM membership_role_events WHERE id = ?", (role_event,))
                self.assertEqual((await client.get(path, headers=other)).status_code, 200)
                self.assertEqual((await client.get(f"/api/organisations/{other_org}/crop-profiles", headers=owner)).status_code, 404)
                invalid_range = await client.post(path, headers=owner, json={
                    **payload, "thresholds": {"temperature_min_c": 30, "temperature_max_c": 20},
                })
                self.assertEqual(invalid_range.status_code, 422)
                invalid_source = await client.post(path, headers=owner, json={
                    **payload, "sources": [{**payload["sources"][0], "url": "javascript:alert(1)"}],
                })
                self.assertEqual(invalid_source.status_code, 422)

    async def test_nasa_power_daily_is_validated_tenant_scoped_and_normalized(self):
        class FakeResponse:
            def __enter__(self): return self
            def __exit__(self, *_): return None
            def read(self):
                return (b'{"properties":{"parameter":{"T2M":{"20261101":21.5,"20261102":-999},'
                       b'"T2M_MAX":{"20261101":28},"T2M_MIN":{"20261101":17},'
                       b'"PRECTOTCORR":{"20261101":1.2},"RH2M":{"20261101":65}}},'
                       b'"parameters":{"T2M":{"units":"C"}},"header":{"fill_value":-999,'
                       b'"time_standard":"UTC"},"geometry":{"coordinates":[28.04,-26.2,1500]}}')

        with tempfile.TemporaryDirectory() as directory:
            async with api_client(Path(directory) / "weather.db") as client:
                async def register(email, name):
                    response = await client.post("/api/register", json={
                        "email": email, "password": "a strong passphrase 123", "organisation": name,
                    })
                    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
                    organisation_id = (await client.get("/api/organisations", headers=headers)).json()[0]["id"]
                    return headers, organisation_id

                owner, organisation_id = await register("weather@example.org", "Weather Farm")
                other, other_org = await register("other-weather@example.org", "Other Weather Farm")
                path = f"/api/organisations/{organisation_id}/climate/nasa-power/daily"
                params = {"latitude": -26.2, "longitude": 28.04, "start": "20261101", "end": "20261102"}
                with patch("backend.app.urllib.request.urlopen", return_value=FakeResponse()) as urlopen:
                    response = await client.post(path, headers=owner, json=params)
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()["source"], "NASA POWER Daily API")
                self.assertEqual(response.json()["records"][0]["temperature_mean_c"], 21.5)
                self.assertIsNone(response.json()["records"][1]["temperature_mean_c"])
                self.assertEqual(response.json()["records"][0]["precipitation_mm_day"], 1.2)
                self.assertIn("time-standard=UTC", urlopen.call_args.args[0].full_url)
                self.assertEqual((await client.post(path, headers=other, json=params)).status_code, 404)
                self.assertEqual((await client.post(
                    f"/api/organisations/{other_org}/climate/nasa-power/daily", headers=owner, json=params,
                )).status_code, 404)
                too_long = await client.post(path, headers=owner, json={**params,"start":"20261001"})
                self.assertEqual(too_long.status_code, 422)
                self.assertEqual((await client.post(path, json=params)).status_code, 401)

    async def test_api_cors_allows_configured_local_frontend_origin(self):
        with tempfile.TemporaryDirectory() as directory:
            async with api_client(Path(directory) / "cors.db") as client:
                response = await client.options("/api/organisations", headers={
                    "Origin": "http://localhost:5173",
                    "Access-Control-Request-Method": "GET",
                    "Access-Control-Request-Headers": "authorization",
                })
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.headers.get("access-control-allow-origin"), "http://localhost:5173")
                self.assertNotIn("access-control-allow-credentials", response.headers)

    async def test_registration_sessions_and_organisation_isolation(self):
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / "identity.db"
            credentials = {"email": "owner@example.org", "password": "example passphrase one"}
            async with api_client(database) as client:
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

            async with api_client(database) as client:
                login = await client.post("/api/login", json=credentials)
                self.assertEqual(login.status_code, 200)
                self.assertEqual(login.headers["Cache-Control"], "no-store")
                renewed = {"Authorization": f"Bearer {login.json()['access_token']}"}
                self.assertEqual((await client.get(path, headers=renewed)).status_code, 200)
                with sqlite3.connect(database) as db:
                    db.execute("UPDATE sessions SET expires_at = 0")
                self.assertEqual((await client.get(path, headers=renewed)).status_code, 401)
