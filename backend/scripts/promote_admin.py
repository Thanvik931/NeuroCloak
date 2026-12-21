"""One-off administrative script to promote an existing user to ADMIN role.

Usage:
    python scripts/promote_admin.py user@example.com
"""

import argparse
import os
import sys
from datetime import datetime, timezone

backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from lib.mongodb import connect_mongodb, get_db


def promote_user_to_admin(email: str) -> bool:
    """Promote an existing user document to ADMIN by email address."""
    normalized = email.strip().lower()
    if not normalized:
        raise ValueError("Email address must not be empty")

    connect_mongodb()
    db = get_db()
    result = db.users.update_one(
        {"email": normalized},
        {"$set": {"role": "ADMIN", "updatedAt": datetime.now(timezone.utc)}},
    )
    return result.matched_count > 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Promote a NeuroCloak user to ADMIN role.")
    parser.add_argument("email", help="Email address of the registered user to promote")
    args = parser.parse_args()

    if promote_user_to_admin(args.email):
        print(f"Promoted {args.email.strip().lower()} to ADMIN.")
        return 0

    print(f"Error: User '{args.email.strip().lower()}' not found.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
