"""CultivaIQ identity and organisation API."""
import hashlib
import hmac
import os
import secrets
import sqlite3
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from contextlib import asynccontextmanager, closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field, SecretStr, StringConstraints, field_validator, model_validator

INSPECTION_ACTIONS = {
    "Inspect substrate and verify probe reading", "Check vent position and inspect leaves",
    "Confirm irrigation line and flow meter", "Record a manual plant health observation",
}
SESSION_SECONDS = 8 * 60 * 60
bearer = HTTPBearer(auto_error=False)
OrganisationName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]

SCHEMA = """
CREATE TABLE IF NOT EXISTS organisations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash BLOB NOT NULL,
    salt BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS memberships (
    organisation_id TEXT NOT NULL REFERENCES organisations(id),
    account_id TEXT NOT NULL REFERENCES accounts(id),
    role TEXT NOT NULL CHECK (role IN ('owner')),
    PRIMARY KEY (organisation_id, account_id)
);
CREATE INDEX IF NOT EXISTS memberships_account ON memberships(account_id);
CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES accounts(id),
    expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS passports (
    id TEXT PRIMARY KEY,
    organisation_id TEXT NOT NULL REFERENCES organisations(id),
    case_id TEXT NOT NULL,
    case_title TEXT NOT NULL,
    zone TEXT NOT NULL,
    action TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Pending approval', 'Approved', 'Rejected')),
    cost_zar INTEGER NOT NULL DEFAULT 0 CHECK (cost_zar >= 0),
    context TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS passports_tenant_created
    ON passports(organisation_id, created_at DESC, id);
CREATE TABLE IF NOT EXISTS passport_events (
    id TEXT PRIMARY KEY,
    organisation_id TEXT NOT NULL,
    passport_id TEXT NOT NULL REFERENCES passports(id),
    event_type TEXT NOT NULL CHECK (event_type IN ('created', 'approval', 'inspection', 'outcome')),
    payload TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES accounts(id),
    created_at TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    UNIQUE (organisation_id, passport_id, idempotency_key),
    FOREIGN KEY (organisation_id) REFERENCES organisations(id)
);
CREATE INDEX IF NOT EXISTS passport_events_tenant_record
    ON passport_events(organisation_id, passport_id, created_at, id);
CREATE TABLE IF NOT EXISTS readings (
    id TEXT PRIMARY KEY,
    organisation_id TEXT NOT NULL REFERENCES organisations(id),
    zone TEXT NOT NULL,
    temperature REAL NOT NULL,
    humidity REAL NOT NULL,
    moisture REAL NOT NULL,
    ec REAL NOT NULL,
    quality TEXT NOT NULL CHECK (quality IN ('valid', 'suspect')),
    source TEXT NOT NULL,
    observed_at TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES accounts(id)
);
CREATE INDEX IF NOT EXISTS readings_tenant_time
    ON readings(organisation_id, observed_at DESC, id);
CREATE TABLE IF NOT EXISTS investigations (
    id TEXT PRIMARY KEY,
    organisation_id TEXT NOT NULL REFERENCES organisations(id),
    zone TEXT NOT NULL,
    title TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('High', 'Medium')),
    status TEXT NOT NULL,
    evidence TEXT NOT NULL,
    hypothesis TEXT NOT NULL,
    confidence INTEGER NOT NULL CHECK (confidence BETWEEN 0 AND 100),
    ruleset TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES accounts(id),
    UNIQUE (organisation_id, zone, title)
);
CREATE INDEX IF NOT EXISTS investigations_tenant_updated
    ON investigations(organisation_id, updated_at DESC, id);
CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    organisation_id TEXT NOT NULL REFERENCES organisations(id),
    external_id TEXT NOT NULL,
    name TEXT NOT NULL,
    device_type TEXT NOT NULL CHECK (device_type IN ('sensor', 'gateway', 'camera', 'equipment')),
    protocol TEXT NOT NULL CHECK (protocol IN ('simulated', 'mqtt', 'https', 'rest', 'modbus')),
    zone TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('simulated', 'setup_required')),
    created_at TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES accounts(id),
    UNIQUE (organisation_id, external_id)
);
CREATE INDEX IF NOT EXISTS devices_tenant_zone ON devices(organisation_id, zone, id);
CREATE TABLE IF NOT EXISTS crop_profiles (
    id TEXT PRIMARY KEY,
    organisation_id TEXT NOT NULL REFERENCES organisations(id),
    crop TEXT NOT NULL CHECK (crop = 'tomato'),
    variety TEXT NOT NULL,
    growth_stage TEXT NOT NULL,
    growing_environment TEXT NOT NULL,
    thresholds TEXT NOT NULL,
    sources TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft', 'review_requested')),
    reviewer TEXT NOT NULL,
    created_at TEXT NOT NULL,
    actor_id TEXT NOT NULL REFERENCES accounts(id)
);
CREATE INDEX IF NOT EXISTS crop_profiles_tenant_created
    ON crop_profiles(organisation_id, created_at DESC, id);
CREATE TABLE IF NOT EXISTS crop_profile_reviews (
    id TEXT PRIMARY KEY,
    organisation_id TEXT NOT NULL REFERENCES organisations(id),
    profile_id TEXT NOT NULL REFERENCES crop_profiles(id),
    reviewer_account_id TEXT NOT NULL REFERENCES accounts(id),
    outcome TEXT NOT NULL CHECK (outcome IN ('linked_reference', 'permission_claim_recorded', 'not_cleared', 'unsuitable')),
    notes TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS crop_profile_reviews_tenant_profile
    ON crop_profile_reviews(organisation_id, profile_id, created_at, id);
CREATE TRIGGER IF NOT EXISTS crop_profile_reviews_no_update
BEFORE UPDATE ON crop_profile_reviews BEGIN
    SELECT RAISE(ABORT, 'crop profile reviews are append-only');
END;
CREATE TRIGGER IF NOT EXISTS crop_profile_reviews_no_delete
BEFORE DELETE ON crop_profile_reviews BEGIN
    SELECT RAISE(ABORT, 'crop profile reviews are append-only');
END;
"""


class Login(BaseModel):
    email: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=12, max_length=128)


class Registration(Login):
    organisation: OrganisationName


class Session(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = SESSION_SECONDS


class Organisation(BaseModel):
    id: str
    name: str
    role: str


class PassportCreate(BaseModel):
    model_config = {"extra": "forbid"}
    id: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    case_id: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    case_title: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    zone: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    action: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    status: str = Field(default="Pending approval", pattern=r"^Pending approval$")
    cost_zar: int = Field(default=0, ge=0, le=100_000_000)
    context: dict
    created_at: str

    @field_validator("created_at")
    @classmethod
    def valid_created_at(cls, value: str) -> str:
        return valid_timestamp(value)


class PassportEventCreate(BaseModel):
    model_config = {"extra": "forbid"}
    kind: str = Field(pattern=r"^(approval|inspection|outcome)$")
    status: str | None = None
    actor: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=1000)
    assessment: str | None = None
    evidence: str | None = Field(default=None, max_length=1000)
    at: str
    idempotency_key: Annotated[str, StringConstraints(min_length=8, max_length=100)]

    @field_validator("at")
    @classmethod
    def valid_event_at(cls, value: str) -> str:
        return valid_timestamp(value)


class Passport(BaseModel):
    id: str
    case_id: str
    case_title: str
    zone: str
    action: str
    status: str
    cost_zar: int
    context: dict
    created_at: str
    events: list[dict]


class FarmMemoryEntry(BaseModel):
    passport_id: str
    case_id: str
    case_title: str
    zone: str
    action: str
    assessment: str
    evidence: str
    inspected_at: str
    evaluated_at: str
    actor_id: str


class ReadingCreate(BaseModel):
    model_config = {"extra": "forbid"}
    zone: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    temperature: float = Field(ge=-20, le=80)
    humidity: float = Field(ge=0, le=100)
    moisture: float = Field(ge=0, le=100)
    ec: float = Field(ge=0, le=20)
    quality: str = Field(default="valid", pattern=r"^(valid|suspect)$")
    source: str = Field(default="simulated", pattern=r"^simulated$")
    observed_at: str

    @field_validator("observed_at")
    @classmethod
    def valid_observed_at(cls, value: str) -> str:
        return valid_timestamp(value)


class ReadingRecord(ReadingCreate):
    id: str
    actor_id: str


class InvestigationSnapshot(BaseModel):
    model_config = {"extra": "forbid"}
    id: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    zone: Annotated[str, StringConstraints(min_length=1, max_length=120)]
    title: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    severity: str = Field(pattern=r"^(High|Medium)$")
    status: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    evidence: list[Annotated[str, StringConstraints(min_length=1, max_length=500)]] = Field(max_length=30)
    hypothesis: Annotated[str, StringConstraints(min_length=1, max_length=1000)]
    confidence: int = Field(ge=0, le=100)
    ruleset: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    created_at: str
    updated_at: str

    @field_validator("created_at", "updated_at")
    @classmethod
    def valid_times(cls, value: str) -> str:
        return valid_timestamp(value)


class InvestigationRecord(InvestigationSnapshot):
    actor_id: str


class DeviceCreate(BaseModel):
    model_config = {"extra": "forbid"}
    external_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
    device_type: str = Field(pattern=r"^(sensor|gateway|camera|equipment)$")
    protocol: str = Field(pattern=r"^(simulated|mqtt|https|rest|modbus)$")
    zone: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class DeviceRecord(DeviceCreate):
    id: str
    status: str
    created_at: str
    actor_id: str


class CropThresholds(BaseModel):
    model_config = {"extra": "forbid"}
    temperature_min_c: float | None = Field(default=None, ge=-10, le=60)
    temperature_max_c: float | None = Field(default=None, ge=-10, le=60)
    humidity_min_pct: float | None = Field(default=None, ge=0, le=100)
    humidity_max_pct: float | None = Field(default=None, ge=0, le=100)
    substrate_moisture_min_pct: float | None = Field(default=None, ge=0, le=100)
    substrate_moisture_max_pct: float | None = Field(default=None, ge=0, le=100)
    ec_min_ms_cm: float | None = Field(default=None, ge=0, le=20)
    ec_max_ms_cm: float | None = Field(default=None, ge=0, le=20)


class CropSource(BaseModel):
    model_config = {"extra": "forbid"}
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=200)]
    publisher: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]
    url: Annotated[str, StringConstraints(strip_whitespace=True, min_length=8, max_length=500)]
    publication_date: str = Field(max_length=40)
    licence: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    retrieved_at: str

    @field_validator("url")
    @classmethod
    def valid_source_url(cls, value: str) -> str:
        if not value.startswith(("https://", "http://")):
            raise ValueError("Source URL must use HTTP or HTTPS")
        return value

    @field_validator("retrieved_at")
    @classmethod
    def valid_retrieval_time(cls, value: str) -> str:
        return valid_timestamp(value)


class CropProfileCreate(BaseModel):
    model_config = {"extra": "forbid"}
    crop: str = Field(default="tomato", pattern=r"^tomato$")
    variety: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    growth_stage: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    growing_environment: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)]
    thresholds: CropThresholds
    sources: list[CropSource] = Field(min_length=1, max_length=10)
    status: str = Field(default="draft", pattern=r"^(draft|review_requested)$")
    reviewer: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)] = "Not assigned"

    @model_validator(mode="after")
    def ordered_ranges(self):
        for low, high in (
            (self.thresholds.temperature_min_c, self.thresholds.temperature_max_c),
            (self.thresholds.humidity_min_pct, self.thresholds.humidity_max_pct),
            (self.thresholds.substrate_moisture_min_pct, self.thresholds.substrate_moisture_max_pct),
            (self.thresholds.ec_min_ms_cm, self.thresholds.ec_max_ms_cm),
        ):
            if low is not None and high is not None and low > high:
                raise ValueError("Threshold minimum must not exceed its maximum")
        return self


class CropProfileRecord(CropProfileCreate):
    id: str
    created_at: str
    actor_id: str
    reviews: list["CropProfileReviewRecord"] = Field(default_factory=list)


class CropProfileReviewCreate(BaseModel):
    model_config = {"extra": "forbid"}
    outcome: str = Field(pattern=r"^(linked_reference|permission_claim_recorded|not_cleared|unsuitable)$")
    notes: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=2000)]


class CropProfileReviewRecord(CropProfileReviewCreate):
    id: str
    profile_id: str
    reviewer_account_id: str
    reviewer_email: EmailStr
    created_at: str


class NasaPowerQuery(BaseModel):
    model_config = {"extra": "forbid"}
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    start: str = Field(pattern=r"^\d{8}$")
    end: str = Field(pattern=r"^\d{8}$")


def fetch_nasa_power_daily(latitude: float, longitude: float, start: str, end: str) -> dict:
    params = urllib.parse.urlencode({
        "parameters": "T2M,T2M_MAX,T2M_MIN,PRECTOTCORR,RH2M",
        "community": "AG", "longitude": longitude, "latitude": latitude,
        "start": start, "end": end, "format": "JSON", "time-standard": "UTC",
    })
    request = urllib.request.Request(
        f"https://power.larc.nasa.gov/api/temporal/daily/point?{params}",
        headers={"Accept": "application/json", "User-Agent": "CultivaIQ/0.1 (agricultural climate context)"},
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            payload = json.loads(response.read())
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as error:
        raise HTTPException(502, "NASA POWER data is temporarily unavailable") from error
    properties = payload.get("properties", {})
    parameters = properties.get("parameter", {})
    if not isinstance(parameters, dict) or "T2M" not in parameters:
        raise HTTPException(502, "NASA POWER returned an unexpected response")
    dates = sorted(parameters["T2M"])
    units = {key: value.get("units", "") for key, value in payload.get("parameters", {}).items()}
    fill = payload.get("header", {}).get("fill_value", -999)
    records = []
    aliases = {
        "T2M": "temperature_mean_c", "T2M_MAX": "temperature_max_c",
        "T2M_MIN": "temperature_min_c", "PRECTOTCORR": "precipitation_mm_day",
        "RH2M": "relative_humidity_pct",
    }
    for day in dates:
        record = {"date": day}
        for source_key, alias in aliases.items():
            raw = parameters.get(source_key, {}).get(day)
            record[alias] = None if raw is None or float(raw) == float(fill) else float(raw)
        records.append(record)
    return {
        "source": "NASA POWER Daily API",
        "source_url": "https://power.larc.nasa.gov/docs/services/api/temporal/daily/",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "time_standard": payload.get("header", {}).get("time_standard", "UTC"),
        "location": {"latitude": payload.get("geometry", {}).get("coordinates", [longitude, latitude])[1],
                     "longitude": payload.get("geometry", {}).get("coordinates", [longitude, latitude])[0]},
        "units": units,
        "records": records,
    }


def password_hash(password: SecretStr, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.get_secret_value().encode(), salt=salt, n=2**17, r=8, p=1,
        maxmem=256 * 1024 * 1024,
    )


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def valid_timestamp(value: str) -> str:
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as error:
        raise ValueError("Timestamp must be ISO 8601") from error
    if parsed.tzinfo is None:
        raise ValueError("Timestamp must include a timezone")
    return parsed.isoformat()


def migrate_database(db: sqlite3.Connection) -> None:
    """Apply additive local SQLite migrations."""
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version > 5:
        raise RuntimeError(f"Database schema version {version} is newer than this application")
    columns = {row["name"] for row in db.execute("PRAGMA table_info(passport_events)")}
    if "idempotency_key" not in columns:
        db.execute("ALTER TABLE passport_events ADD COLUMN idempotency_key TEXT")
        db.execute(
            "UPDATE passport_events SET idempotency_key = id WHERE idempotency_key IS NULL"
        )
        db.execute(
            """CREATE UNIQUE INDEX IF NOT EXISTS passport_events_idempotency
               ON passport_events(organisation_id, passport_id, idempotency_key)"""
        )
    db.execute("PRAGMA user_version = 5")


def create_app(database: Path) -> FastAPI:
    @contextmanager
    def connect():
        with closing(sqlite3.connect(database, timeout=10)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            db.execute("PRAGMA journal_mode = WAL")
            yield db
            db.commit()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        database.parent.mkdir(parents=True, exist_ok=True)
        with connect() as db:
            db.executescript(SCHEMA)
            migrate_database(db)
        yield

    app = FastAPI(title="CultivaIQ API", lifespan=lifespan)
    configured_origins = os.environ.get(
        "CULTIVAIQ_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in configured_origins.split(",") if origin.strip()],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        max_age=600,
    )

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_: Request, error: RequestValidationError):
        fields = [list(item["loc"]) for item in error.errors()]
        return JSONResponse({"detail": "Invalid request", "fields": fields}, status_code=422)

    def issue_session(db: sqlite3.Connection, account_id: str) -> Session:
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        db.execute("DELETE FROM sessions WHERE expires_at <= ?", (now,))
        db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (token_digest(token), account_id, now + SESSION_SECONDS))
        return Session(access_token=token)

    def current_session(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
        if credentials and len(credentials.credentials) == 43:
            with connect() as db:
                row = db.execute(
                    "SELECT account_id, digest FROM sessions WHERE digest = ? AND expires_at > ?",
                    (token_digest(credentials.credentials), int(time.time())),
                ).fetchone()
            if row:
                return row
        raise HTTPException(401, "Sign-in required", headers={"WWW-Authenticate": "Bearer"})

    @app.post("/api/register", response_model=Session, status_code=201)
    def register(payload: Registration, response: Response):
        salt = secrets.token_bytes(16)
        hashed = password_hash(payload.password, salt)
        account_id = str(uuid4())
        organisation_id = str(uuid4())
        with connect() as db:
            result = db.execute(
                "INSERT INTO accounts VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING",
                (account_id, payload.email.casefold(), hashed, salt),
            )
            if result.rowcount == 0:
                raise HTTPException(409, "Account already exists")
            db.execute("INSERT INTO organisations VALUES (?, ?)", (organisation_id, payload.organisation))
            db.execute("INSERT INTO memberships VALUES (?, ?, 'owner')", (organisation_id, account_id))
            session = issue_session(db, account_id)
        response.headers["Cache-Control"] = "no-store"
        return session

    @app.post("/api/login", response_model=Session)
    def login(payload: Login, response: Response):
        with connect() as db:
            account = db.execute("SELECT * FROM accounts WHERE email = ?", (payload.email.casefold(),)).fetchone()
        candidate = password_hash(payload.password, account["salt"] if account else bytes(16))
        if not account or not hmac.compare_digest(candidate, account["password_hash"]):
            raise HTTPException(401, "Invalid sign-in details", headers={"WWW-Authenticate": "Bearer"})
        with connect() as db:
            session = issue_session(db, account["id"])
        response.headers["Cache-Control"] = "no-store"
        return session

    @app.post("/api/logout", status_code=204)
    def logout(session: Annotated[sqlite3.Row, Depends(current_session)]):
        with connect() as db:
            db.execute("DELETE FROM sessions WHERE digest = ?", (session["digest"],))
        return Response(status_code=204)

    @app.get("/api/organisations", response_model=list[Organisation])
    def organisations(session: Annotated[sqlite3.Row, Depends(current_session)]):
        with connect() as db:
            rows = db.execute(
                """SELECT o.id, o.name, m.role FROM memberships m
                   JOIN organisations o ON o.id = m.organisation_id
                   WHERE m.account_id = ? ORDER BY o.name, o.id""",
                (session["account_id"],),
            ).fetchall()
        return [dict(row) for row in rows]

    @app.get("/api/organisations/{organisation_id}", response_model=Organisation)
    def organisation(organisation_id: str, session: Annotated[sqlite3.Row, Depends(current_session)]):
        with connect() as db:
            row = db.execute(
                """SELECT o.id, o.name, m.role FROM memberships m
                   JOIN organisations o ON o.id = m.organisation_id
                   WHERE m.account_id = ? AND o.id = ?""",
                (session["account_id"], organisation_id),
            ).fetchone()
        if row is None:
            raise HTTPException(404, "Organisation not found")
        return dict(row)

    def membership(db: sqlite3.Connection, account_id: str, organisation_id: str):
        row = db.execute(
            "SELECT role FROM memberships WHERE account_id = ? AND organisation_id = ?",
            (account_id, organisation_id),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Organisation not found")
        return row

    @app.get("/api/organisations/{organisation_id}/crop-profiles", response_model=list[CropProfileRecord])
    def list_crop_profiles(organisation_id: str, session: Annotated[sqlite3.Row, Depends(current_session)]):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            rows = db.execute(
                """SELECT id, crop, variety, growth_stage, growing_environment, thresholds, sources,
                          status, reviewer, created_at, actor_id
                   FROM crop_profiles WHERE organisation_id = ? ORDER BY created_at DESC, id""",
                (organisation_id,),
            ).fetchall()
            reviews = db.execute(
                """SELECT r.id, r.profile_id, r.outcome, r.notes, r.reviewer_account_id,
                          a.email AS reviewer_email, r.created_at
                   FROM crop_profile_reviews r JOIN accounts a ON a.id = r.reviewer_account_id
                   WHERE r.organisation_id = ? ORDER BY r.created_at, r.id""",
                (organisation_id,),
            ).fetchall()
        by_profile: dict[str, list[dict]] = {}
        for review in reviews:
            by_profile.setdefault(review["profile_id"], []).append(dict(review))
        return [{**dict(row), "thresholds": json.loads(row["thresholds"]),
                 "sources": json.loads(row["sources"]), "reviews": by_profile.get(row["id"], [])}
                for row in rows]

    @app.post("/api/organisations/{organisation_id}/climate/nasa-power/daily")
    def nasa_power_daily(
        organisation_id: str,
        payload: NasaPowerQuery,
        session: Annotated[sqlite3.Row, Depends(current_session)],
    ):
        try:
            start_date = datetime.strptime(payload.start, "%Y%m%d").date()
            end_date = datetime.strptime(payload.end, "%Y%m%d").date()
        except ValueError as error:
            raise HTTPException(422, "Dates must be valid YYYYMMDD calendar dates") from error
        today_utc = datetime.now(timezone.utc).date()
        if start_date > end_date or end_date > today_utc or (end_date - start_date).days > 30:
            raise HTTPException(422, "Select a past date range of at most 31 days")
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
        return fetch_nasa_power_daily(payload.latitude, payload.longitude, payload.start, payload.end)

    @app.post("/api/organisations/{organisation_id}/crop-profiles", response_model=CropProfileRecord, status_code=201)
    def create_crop_profile(
        organisation_id: str,
        payload: CropProfileCreate,
        session: Annotated[sqlite3.Row, Depends(current_session)],
    ):
        record = {
            "id": str(uuid4()), "organisation_id": organisation_id,
            **payload.model_dump(mode="json"),
            "thresholds": json.dumps(payload.thresholds.model_dump(), separators=(",", ":")),
            "sources": json.dumps([source.model_dump() for source in payload.sources], separators=(",", ":")),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "actor_id": session["account_id"],
        }
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            db.execute(
                """INSERT INTO crop_profiles
                   (id, organisation_id, crop, variety, growth_stage, growing_environment,
                    thresholds, sources, status, reviewer, created_at, actor_id)
                   VALUES (:id, :organisation_id, :crop, :variety, :growth_stage, :growing_environment,
                           :thresholds, :sources, :status, :reviewer, :created_at, :actor_id)""",
                record,
            )
        return {
            **{key: value for key, value in record.items() if key != "organisation_id"},
            "thresholds": payload.thresholds.model_dump(),
            "sources": [source.model_dump() for source in payload.sources],
            "reviews": [],
        }

    @app.post(
        "/api/organisations/{organisation_id}/crop-profiles/{profile_id}/reviews",
        response_model=CropProfileReviewRecord,
        status_code=201,
    )
    def review_crop_profile(
        organisation_id: str,
        profile_id: str,
        payload: CropProfileReviewCreate,
        session: Annotated[sqlite3.Row, Depends(current_session)],
    ):
        review = {
            "id": str(uuid4()), "organisation_id": organisation_id, "profile_id": profile_id,
            "reviewer_account_id": session["account_id"], **payload.model_dump(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            exists = db.execute(
                "SELECT 1 FROM crop_profiles WHERE id = ? AND organisation_id = ?",
                (profile_id, organisation_id),
            ).fetchone()
            if exists is None:
                raise HTTPException(404, "Crop profile not found")
            db.execute(
                """INSERT INTO crop_profile_reviews
                   (id, organisation_id, profile_id, reviewer_account_id, outcome, notes, created_at)
                   VALUES (:id, :organisation_id, :profile_id, :reviewer_account_id, :outcome, :notes, :created_at)""",
                review,
            )
            reviewer_email = db.execute(
                "SELECT email FROM accounts WHERE id = ?", (session["account_id"],)
            ).fetchone()["email"]
        return {**{key: value for key, value in review.items() if key != "organisation_id"},
                "reviewer_email": reviewer_email}

    @app.get("/api/organisations/{organisation_id}/devices", response_model=list[DeviceRecord])
    def list_devices(organisation_id: str, session: Annotated[sqlite3.Row, Depends(current_session)]):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            rows = db.execute(
                """SELECT id, external_id, name, device_type, protocol, zone, status, created_at, actor_id
                   FROM devices WHERE organisation_id = ? ORDER BY zone, name, id""",
                (organisation_id,),
            ).fetchall()
        return [dict(row) for row in rows]

    @app.post("/api/organisations/{organisation_id}/devices", response_model=DeviceRecord, status_code=201)
    def create_device(
        organisation_id: str,
        payload: DeviceCreate,
        session: Annotated[sqlite3.Row, Depends(current_session)],
    ):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            record = {
                "id": str(uuid4()), "organisation_id": organisation_id, **payload.model_dump(),
                "status": "simulated" if payload.protocol == "simulated" else "setup_required",
                "created_at": datetime.now(timezone.utc).isoformat(), "actor_id": session["account_id"],
            }
            try:
                db.execute(
                    """INSERT INTO devices
                       (id, organisation_id, external_id, name, device_type, protocol, zone, status, created_at, actor_id)
                       VALUES (:id, :organisation_id, :external_id, :name, :device_type, :protocol,
                               :zone, :status, :created_at, :actor_id)""",
                    record,
                )
            except sqlite3.IntegrityError as error:
                if "devices.organisation_id, devices.external_id" in str(error):
                    raise HTTPException(409, "Device identifier already exists in this organisation") from error
                raise
        return {key: value for key, value in record.items() if key != "organisation_id"}

    def passport_record(db: sqlite3.Connection, organisation_id: str, passport_id: str):
        row = db.execute(
            "SELECT * FROM passports WHERE organisation_id = ? AND id = ?",
            (organisation_id, passport_id),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Decision Passport not found")
        events = db.execute(
            """SELECT id, event_type, payload, created_at, actor_id FROM passport_events
               WHERE organisation_id = ? AND passport_id = ?""",
            (organisation_id, passport_id),
        ).fetchall()
        events = sorted(events, key=lambda event: (event["created_at"], event["id"]))
        return {
            "id": row["id"], "case_id": row["case_id"], "case_title": row["case_title"],
            "zone": row["zone"], "action": row["action"], "status": row["status"],
            "cost_zar": row["cost_zar"], "context": json.loads(row["context"]),
            "created_at": row["created_at"],
            "events": [{"kind": event["event_type"], **json.loads(event["payload"]),
                        "at": event["created_at"], "actor_id": event["actor_id"]} for event in events],
        }

    @app.get("/api/organisations/{organisation_id}/passports", response_model=list[Passport])
    def list_passports(organisation_id: str, session: Annotated[sqlite3.Row, Depends(current_session)]):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            ids = db.execute(
                "SELECT id FROM passports WHERE organisation_id = ? ORDER BY created_at DESC, id",
                (organisation_id,),
            ).fetchall()
            return [passport_record(db, organisation_id, row["id"]) for row in ids]

    @app.get("/api/organisations/{organisation_id}/readings", response_model=list[ReadingRecord])
    def list_readings(
        organisation_id: str,
        session: Annotated[sqlite3.Row, Depends(current_session)],
        limit: Annotated[int, Query(ge=1, le=500)] = 100,
    ):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            rows = db.execute(
                """SELECT id, organisation_id, zone, temperature, humidity, moisture, ec,
                          quality, source, observed_at, actor_id
                   FROM readings WHERE organisation_id = ?
                   ORDER BY observed_at DESC, id LIMIT ?""",
                (organisation_id, limit),
            ).fetchall()
        return [
            {key: value for key, value in dict(row).items() if key != "organisation_id"}
            for row in rows
        ]

    @app.post("/api/organisations/{organisation_id}/readings", response_model=ReadingRecord, status_code=201)
    def create_reading(
        organisation_id: str,
        payload: ReadingCreate,
        session: Annotated[sqlite3.Row, Depends(current_session)],
    ):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            record = {
                "id": str(uuid4()), "organisation_id": organisation_id, **payload.model_dump(),
                "actor_id": session["account_id"],
            }
            db.execute(
                """INSERT INTO readings
                   (id, organisation_id, zone, temperature, humidity, moisture, ec, quality, source, observed_at, actor_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                tuple(record[key] for key in (
                    "id", "organisation_id", "zone", "temperature", "humidity", "moisture",
                    "ec", "quality", "source", "observed_at", "actor_id",
                )),
            )
            return {key: value for key, value in record.items() if key != "organisation_id"}

    @app.get("/api/organisations/{organisation_id}/investigations", response_model=list[InvestigationRecord])
    def list_investigations(
        organisation_id: str,
        session: Annotated[sqlite3.Row, Depends(current_session)],
    ):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            rows = db.execute(
                """SELECT id, zone, title, severity, status, evidence, hypothesis, confidence,
                          ruleset, created_at, updated_at, actor_id
                   FROM investigations WHERE organisation_id = ?
                   ORDER BY updated_at DESC, id""",
                (organisation_id,),
            ).fetchall()
        return [{**dict(row), "evidence": json.loads(row["evidence"])} for row in rows]

    @app.put("/api/organisations/{organisation_id}/investigations/{investigation_id}",
             response_model=InvestigationRecord)
    def save_investigation(
        organisation_id: str,
        investigation_id: str,
        payload: InvestigationSnapshot,
        session: Annotated[sqlite3.Row, Depends(current_session)],
    ):
        if payload.id != investigation_id:
            raise HTTPException(422, "Investigation identifier does not match the request path")
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            db.execute(
                """INSERT INTO investigations
                   (id, organisation_id, zone, title, severity, status, evidence, hypothesis,
                    confidence, ruleset, created_at, updated_at, actor_id)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(organisation_id, zone, title) DO UPDATE SET
                     severity=excluded.severity, status=excluded.status, evidence=excluded.evidence,
                     hypothesis=excluded.hypothesis, confidence=excluded.confidence,
                     ruleset=excluded.ruleset, updated_at=excluded.updated_at, actor_id=excluded.actor_id""",
                (payload.id, organisation_id, payload.zone, payload.title, payload.severity,
                 payload.status, json.dumps(payload.evidence, separators=(",", ":")),
                 payload.hypothesis, payload.confidence, payload.ruleset,
                 payload.created_at, payload.updated_at, session["account_id"]),
            )
            row = db.execute(
                """SELECT id, zone, title, severity, status, evidence, hypothesis, confidence,
                          ruleset, created_at, updated_at, actor_id
                   FROM investigations WHERE organisation_id = ? AND zone = ? AND title = ?""",
                (organisation_id, payload.zone, payload.title),
            ).fetchone()
        return {**dict(row), "evidence": json.loads(row["evidence"])}

    @app.get("/api/organisations/{organisation_id}/memory", response_model=list[FarmMemoryEntry])
    def farm_memory(
        organisation_id: str,
        session: Annotated[sqlite3.Row, Depends(current_session)],
        query: Annotated[str, Query(max_length=200)] = "",
        assessment: str | None = None,
        limit: Annotated[int, Query(ge=1, le=100)] = 50,
        offset: Annotated[int, Query(ge=0, le=10000)] = 0,
    ):
        if assessment is not None and assessment not in {"Successful", "Unsuccessful", "Inconclusive"}:
            raise HTTPException(422, "Unknown outcome assessment")
        search = query.strip().casefold()
        clauses = ["p.organisation_id = ?"]
        params: list[object] = [organisation_id]
        if assessment:
            clauses.append("json_extract(outcome.payload, '$.assessment') = ?")
            params.append(assessment)
        if search:
            clauses.append("""(
                lower(p.case_title) LIKE ? OR lower(p.case_id) LIKE ? OR lower(p.zone) LIKE ?
                OR lower(p.action) LIKE ? OR lower(json_extract(outcome.payload, '$.evidence')) LIKE ?
            )""")
            pattern = f"%{search}%"
            params.extend([pattern] * 5)
        params.extend([limit, offset])
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            rows = db.execute(
                f"""SELECT p.id AS passport_id, p.case_id, p.case_title, p.zone, p.action,
                           outcome.payload AS outcome_payload, outcome.created_at AS evaluated_at,
                           outcome.actor_id, inspection.created_at AS inspected_at
                    FROM passports p
                    JOIN passport_events inspection
                      ON inspection.organisation_id = p.organisation_id
                     AND inspection.passport_id = p.id AND inspection.event_type = 'inspection'
                    JOIN passport_events outcome
                      ON outcome.organisation_id = p.organisation_id
                     AND outcome.passport_id = p.id AND outcome.event_type = 'outcome'
                    WHERE {" AND ".join(clauses)}
                    ORDER BY outcome.created_at DESC, p.id
                    LIMIT ? OFFSET ?""",
                params,
            ).fetchall()
        entries = []
        for row in rows:
            payload = json.loads(row["outcome_payload"])
            entry = {
                "passport_id": row["passport_id"], "case_id": row["case_id"],
                "case_title": row["case_title"], "zone": row["zone"], "action": row["action"],
                "assessment": payload["assessment"], "evidence": payload["evidence"],
                "inspected_at": row["inspected_at"], "evaluated_at": row["evaluated_at"],
                "actor_id": row["actor_id"],
            }
            entries.append(entry)
        return entries

    @app.post("/api/organisations/{organisation_id}/passports", response_model=Passport, status_code=201)
    def create_passport(organisation_id: str, payload: PassportCreate,
                        session: Annotated[sqlite3.Row, Depends(current_session)]):
        if payload.action not in INSPECTION_ACTIONS:
            raise HTTPException(422, "Only manual inspection recommendations are allowed")
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            try:
                db.execute(
                    """INSERT INTO passports VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (payload.id, organisation_id, payload.case_id, payload.case_title, payload.zone,
                     payload.action, payload.status, payload.cost_zar,
                     json.dumps(payload.context, separators=(",", ":"), sort_keys=True), payload.created_at),
                )
            except sqlite3.IntegrityError as error:
                if "passports.id" in str(error):
                    raise HTTPException(409, "Decision Passport already exists") from error
                raise
            db.execute(
                """INSERT INTO passport_events (id, organisation_id, passport_id, event_type, payload, actor_id, created_at, idempotency_key)
                   VALUES (?, ?, ?, 'created', ?, ?, ?, ?)""",
                (str(uuid4()), organisation_id, payload.id,
                 json.dumps({"status": "Pending approval"}, separators=(",", ":")),
                 session["account_id"], payload.created_at, f"created:{payload.id}"),
            )
            return passport_record(db, organisation_id, payload.id)

    @app.post("/api/organisations/{organisation_id}/passports/{passport_id}/events",
              response_model=Passport, status_code=201)
    def append_passport_event(organisation_id: str, passport_id: str, payload: PassportEventCreate,
                              session: Annotated[sqlite3.Row, Depends(current_session)]):
        with connect() as db:
            membership(db, session["account_id"], organisation_id)
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute(
                """SELECT 1 FROM passport_events
                   WHERE organisation_id = ? AND passport_id = ? AND idempotency_key = ?""",
                (organisation_id, passport_id, payload.idempotency_key),
            ).fetchone()
            if existing:
                return passport_record(db, organisation_id, passport_id)
            current = passport_record(db, organisation_id, passport_id)
            event_payload: dict
            next_status = current["status"]
            if payload.kind == "approval":
                if payload.actor or payload.notes or payload.assessment or payload.evidence:
                    raise HTTPException(422, "Approval event contains unsupported fields")
                if current["status"] != "Pending approval" or payload.status not in {"Approved", "Rejected"}:
                    raise HTTPException(409, "Decision cannot be approved in its current state")
                if payload.status == "Approved" and current["action"] not in INSPECTION_ACTIONS:
                    raise HTTPException(422, "Only approved manual inspection tasks are allowed")
                next_status = payload.status
                event_payload = {"status": payload.status}
            elif payload.kind == "inspection":
                if payload.status or payload.assessment or payload.evidence:
                    raise HTTPException(422, "Inspection event contains unsupported fields")
                if current["status"] != "Approved" or any(item["kind"] == "inspection" for item in current["events"]):
                    raise HTTPException(409, "Inspection cannot be recorded in its current state")
                if not payload.actor or not payload.actor.strip() or not payload.notes or not payload.notes.strip():
                    raise HTTPException(422, "Inspection actor and notes are required")
                event_payload = {"actor": payload.actor.strip(), "notes": payload.notes.strip()}
            else:
                if payload.status or payload.actor or payload.notes:
                    raise HTTPException(422, "Outcome event contains unsupported fields")
                if current["status"] != "Approved" or not any(item["kind"] == "inspection" for item in current["events"]) or any(item["kind"] == "outcome" for item in current["events"]):
                    raise HTTPException(409, "Outcome cannot be recorded in its current state")
                if payload.assessment not in {"Successful", "Unsuccessful", "Inconclusive"} or not payload.evidence or not payload.evidence.strip():
                    raise HTTPException(422, "A valid assessment and evidence are required")
                event_payload = {"assessment": payload.assessment, "evidence": payload.evidence.strip()}
            db.execute("UPDATE passports SET status = ? WHERE organisation_id = ? AND id = ?",
                       (next_status, organisation_id, passport_id))
            db.execute(
                """INSERT INTO passport_events
                   (id, organisation_id, passport_id, event_type, payload, actor_id, created_at, idempotency_key)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (str(uuid4()), organisation_id, passport_id, payload.kind,
                 json.dumps(event_payload, separators=(",", ":"), sort_keys=True),
                 session["account_id"], payload.at, payload.idempotency_key),
            )
            return passport_record(db, organisation_id, passport_id)

    return app


app = create_app(Path(os.environ.get("CULTIVAIQ_DATABASE", ".cultivaiq/identity.sqlite3")))
