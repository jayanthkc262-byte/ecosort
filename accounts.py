"""Credential storage and revocable per-user sessions for the local edition."""

from contextlib import closing, contextmanager
import hashlib
import hmac
import secrets
import sqlite3
import time
from fastapi import HTTPException
from pydantic import BaseModel, Field


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_]+$")
    password: str = Field(min_length=10, max_length=128)


@contextmanager
def accounts(path):
    with (
        closing(sqlite3.connect(path.with_suffix(".accounts.db"), timeout=10)) as db,
        db,
    ):
        db.execute("PRAGMA foreign_keys=ON")
        db.execute(
            "CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,uid TEXT UNIQUE,salt BLOB,verifier BLOB)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,owner TEXT REFERENCES users(uid) ON DELETE CASCADE,expires REAL)"
        )
        yield db


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def login(path, credentials, response, create, old):
    name = credentials.username.lower()
    with accounts(path) as db:
        row = db.execute(
            "SELECT uid,salt,verifier FROM users WHERE name=?", (name,)
        ).fetchone()
        salt = row[1] if row else secrets.token_bytes(16)
        key = hashlib.scrypt(
            credentials.password.encode(), salt=salt, n=16384, r=8, p=5, dklen=32
        )
        if create:
            uid = secrets.token_hex(16)
            if not db.execute(
                "INSERT OR IGNORE INTO users VALUES (?,?,?,?)", (name, uid, salt, key)
            ).rowcount:
                raise HTTPException(409, "Username unavailable. Choose another.")
        elif not row or not hmac.compare_digest(row[2], key):
            raise HTTPException(401, "Username or password is incorrect.")
        else:
            uid = row[0]
        token = secrets.token_hex(32)
        db.execute(
            "DELETE FROM sessions WHERE expires<=? OR id=?", (time.time(), digest(old))
        )
        db.execute(
            "INSERT INTO sessions VALUES (?,?,?)",
            (digest(token), uid, time.time() + 86400),
        )
    response.set_cookie("eco4", token, httponly=True, samesite="strict", max_age=86400)
    return dict(username=name)


def user(path, token):
    if not token:
        return None
    with accounts(path) as db:
        return db.execute(
            "SELECT name,uid FROM users JOIN sessions ON users.uid=sessions.owner WHERE id=? AND expires>?",
            (digest(token), time.time()),
        ).fetchone()


def logout(path, token, response, delete=False):
    with accounts(path) as db:
        if delete:
            db.execute(
                "DELETE FROM users WHERE uid IN (SELECT owner FROM sessions WHERE id=?)",
                (digest(token),),
            )
        db.execute("DELETE FROM sessions WHERE id=?", (digest(token),))
    response.delete_cookie("eco4")
    return {}
