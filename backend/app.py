"""CultivaIQ identity and organisation API."""
import hashlib
import hmac
import os
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager, closing, contextmanager
from pathlib import Path
from typing import Annotated
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field, SecretStr, StringConstraints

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


def password_hash(password: SecretStr, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.get_secret_value().encode(), salt=salt, n=2**17, r=8, p=1,
        maxmem=256 * 1024 * 1024,
    )


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_app(database: Path) -> FastAPI:
    @contextmanager
    def connect():
        with closing(sqlite3.connect(database)) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")
            with db:
                yield db

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        database.parent.mkdir(parents=True, exist_ok=True)
        with connect() as db:
            db.executescript(SCHEMA)
        yield

    app = FastAPI(title="CultivaIQ API", lifespan=lifespan)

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

    return app


app = create_app(Path(os.environ.get("CULTIVAIQ_DATABASE", ".cultivaiq/identity.sqlite3")))
