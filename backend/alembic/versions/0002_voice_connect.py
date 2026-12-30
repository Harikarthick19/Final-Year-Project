"""Add LogiCore Voice Connect device pairing, push, and live call tables

Revision ID: 0002_voice_connect
Revises: 0001_initial_schema
Create Date: 2026-12-30
"""
from __future__ import annotations

from alembic import op
from backend.app.database import Base
from backend.app import models  # noqa: F401


revision = "0002_voice_connect"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    for table_name in [
        "driver_pairing_tokens",
        "driver_devices",
        "push_subscriptions",
        "voice_call_sessions",
        "voice_call_events",
    ]:
        table = Base.metadata.tables.get(table_name)
        if table is not None:
            table.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table_name in [
        "voice_call_events",
        "voice_call_sessions",
        "push_subscriptions",
        "driver_devices",
        "driver_pairing_tokens",
    ]:
        table = Base.metadata.tables.get(table_name)
        if table is not None:
            table.drop(bind=bind, checkfirst=True)
