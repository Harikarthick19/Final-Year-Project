from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import get_settings
from backend.app.database import init_db
from backend.app.routers import ai, auth, operations, platform, team, tracking, verification, voice_connect


def create_app() -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db()
        watchdog_task = asyncio.create_task(voice_connect.voice_watchdog_loop())
        try:
            yield
        finally:
            watchdog_task.cancel()
            with suppress(asyncio.CancelledError):
                await watchdog_task

    app = FastAPI(
        title="LogiCore Intelligent Logistics & Voice Connect API",
        version="2.0.0",
        description=(
            "Multi-tenant RBAC, LogiCore Voice Connect two-device browser calling, "
            "accessible driver verification, consent-based GPS tracking, and explainable ETA/delay prediction."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "environment": settings.environment}

    app.include_router(auth.router)
    app.include_router(platform.router)
    app.include_router(team.router)
    app.include_router(operations.router)
    app.include_router(verification.router)
    app.include_router(tracking.router)
    app.include_router(ai.router)
    app.include_router(voice_connect.router)

    return app


app = create_app()
