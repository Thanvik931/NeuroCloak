"""Pytest fixtures for NeuroCloak Backend API & ML Services."""

import os
import re
import sys
from datetime import datetime, timezone, timedelta
from types import SimpleNamespace
from bson import ObjectId
import pytest
import jwt as pyjwt

# Ensure backend root is on sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app import app
from config import Config
from lib import mongodb as mongo_mod


class _InMemoryCursor:
    def __init__(self, docs: list[dict]):
        self._docs = list(docs)

    def sort(self, key_or_list, direction: int = 1):
        if isinstance(key_or_list, list):
            for field, d in reversed(key_or_list):
                self._docs.sort(key=lambda x: str(x.get(field, "")), reverse=(d < 0))
        else:
            self._docs.sort(
                key=lambda x: str(x.get(key_or_list, "")),
                reverse=(direction < 0),
            )
        return self

    def skip(self, n: int):
        self._docs = self._docs[n:]
        return self

    def limit(self, n: int):
        self._docs = self._docs[:n]
        return self

    def __iter__(self):
        return iter(self._docs)


class _InMemoryCollection:
    def __init__(self):
        self._docs: list[dict] = []

    def create_index(self, *args, **kwargs):
        return None

    @staticmethod
    def _matches(doc: dict, filt: dict | None) -> bool:
        if not filt:
            return True
        for k, v in filt.items():
            val = doc.get(k)
            if isinstance(v, re.Pattern):
                if not isinstance(val, str) or not v.search(val):
                    return False
            elif isinstance(v, dict):
                for op, target in v.items():
                    if op == "$ne" and val == target:
                        return False
                    if op == "$gte" and (val is None or val < target):
                        return False
                    if op == "$lte" and (val is None or val > target):
                        return False
                    if op == "$in" and val not in target:
                        return False
            else:
                if val != v:
                    return False
        return True

    def insert_one(self, doc: dict):
        copy = dict(doc)
        if "_id" not in copy:
            copy["_id"] = ObjectId()
        self._docs.append(copy)
        return SimpleNamespace(inserted_id=copy["_id"])

    def insert_many(self, docs: list[dict]):
        ids = []
        for d in docs:
            res = self.insert_one(d)
            ids.append(res.inserted_id)
        return SimpleNamespace(inserted_ids=ids)

    def find_one(self, filt: dict | None = None, sort=None):
        matches = [dict(d) for d in self._docs if self._matches(d, filt)]
        if sort:
            matches = list(_InMemoryCursor(matches).sort(sort))
        return matches[0] if matches else None

    def find(self, filt: dict | None = None):
        return _InMemoryCursor([dict(d) for d in self._docs if self._matches(d, filt)])

    def count_documents(self, filt: dict | None = None) -> int:
        return sum(1 for d in self._docs if self._matches(d, filt))

    def update_one(self, filt: dict, update: dict):
        matched = 0
        for d in self._docs:
            if self._matches(d, filt):
                matched += 1
                if "$set" in update:
                    d.update(update["$set"])
                if "$inc" in update:
                    for k, v in update["$inc"].items():
                        d[k] = d.get(k, 0) + v
                break
        return SimpleNamespace(matched_count=matched)

    def find_one_and_update(self, filt: dict, update: dict, return_document=True):
        for d in self._docs:
            if self._matches(d, filt):
                if "$set" in update:
                    d.update(update["$set"])
                if "$inc" in update:
                    for k, v in update["$inc"].items():
                        d[k] = d.get(k, 0) + v
                return dict(d)
        return None

    def delete_many(self, filt: dict | None = None):
        before = len(self._docs)
        self._docs = [d for d in self._docs if not self._matches(d, filt)]
        return SimpleNamespace(deleted_count=before - len(self._docs))

    def aggregate(self, pipeline: list):
        return []


class _InMemoryDB:
    def __init__(self):
        self._cols: dict[str, _InMemoryCollection] = {}

    def __getitem__(self, name: str) -> _InMemoryCollection:
        if name not in self._cols:
            self._cols[name] = _InMemoryCollection()
        return self._cols[name]

    def __getattr__(self, name: str) -> _InMemoryCollection:
        return self[name]


def _seed_minimal_systems(db):
    if db["aisystems"].count_documents({}) == 0:
        now = datetime.now(timezone.utc)
        for name, domain in [
            ("CreditApproval-AI (UCI German Credit)", "finance"),
            ("MedDiag-Vision (Clinical Triage)", "healthcare"),
            ("Industrial-Telemetry-Monitor", "industrial"),
        ]:
            res = db["aisystems"].insert_one({
                "name": name,
                "domain": domain,
                "description": f"Seeded {domain} system",
                "isActive": True,
                "accuracy": 0.0,
                "precision": 0.0,
                "recall": 0.0,
                "fairnessScore": 0.0,
                "trainingDatasetSize": 0,
                "createdAt": now,
                "updatedAt": now,
            })
            sys_oid = res.inserted_id
            if db["governancerules"].count_documents({"aiSystemId": sys_oid}) == 0:
                default_rules = [
                    ("fairness", "Demographic Group Disparity Audit", 0.2),
                    ("ethics", "Adverse Outcome Human Review", 0.15),
                    ("safety", "Domain Probability Bounds Check", 0.15),
                    ("legal", "Audit Trail Completeness", 0.1),
                ]
                for category, rule_name, weight in default_rules:
                    db["governancerules"].insert_one({
                        "aiSystemId": sys_oid,
                        "name": rule_name,
                        "description": f"Default {category} rule for {domain}",
                        "category": category,
                        "severity": "HIGH",
                        "isActive": True,
                        "weight": weight,
                        "createdAt": now,
                        "updatedAt": now,
                    })


@pytest.fixture(scope="session")
def flask_app():
    """Session-scoped Flask application instance."""
    app.config["TESTING"] = True
    from lib.limiter import limiter

    limiter.enabled = False
    try:
        db = mongo_mod.connect_mongodb()
    except Exception:
        # Local offline fallback when no mongod daemon is running
        db = _InMemoryDB()
        mongo_mod._db = db
    _seed_minimal_systems(db)
    return app


@pytest.fixture
def client(flask_app):
    """Provides test HTTP client."""
    with flask_app.test_client() as test_client:
        yield test_client


@pytest.fixture
def admin_token():
    """Generates a verified JWT token with ADMIN role."""
    exp = datetime.now(timezone.utc) + timedelta(hours=2)
    return pyjwt.encode(
        {
            "userId": "test-admin-uid-001",
            "role": "ADMIN",
            "exp": exp,
            "iat": datetime.now(timezone.utc),
        },
        Config.JWT_SECRET,
        algorithm="HS256",
    )


@pytest.fixture
def viewer_token():
    """Generates a verified JWT token with VIEWER role."""
    exp = datetime.now(timezone.utc) + timedelta(hours=2)
    return pyjwt.encode(
        {
            "userId": "test-viewer-uid-002",
            "role": "VIEWER",
            "exp": exp,
            "iat": datetime.now(timezone.utc),
        },
        Config.JWT_SECRET,
        algorithm="HS256",
    )


@pytest.fixture
def admin_headers(admin_token):
    return {
        "Authorization": f"Bearer {admin_token}",
        "Content-Type": "application/json",
    }


@pytest.fixture
def viewer_headers(viewer_token):
    return {
        "Authorization": f"Bearer {viewer_token}",
        "Content-Type": "application/json",
    }
