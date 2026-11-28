import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.db.database import engine, Base
from backend.app.models import routine as _routine_models  # noqa: F401
from backend.app.models import community as _community_models  # noqa: F401
from backend.app.routers import auth, household, env, iaq, routine, chat, community

logger = logging.getLogger("vayu")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.JWT_SECRET_KEY.startswith("vayu_super_secret") or settings.JWT_SECRET_KEY.startswith("dev_secret"):
        logger.warning("Using default development JWT_SECRET_KEY. Set a strong random key in production .env.")
    # Startup: Ensure database schema tables exist when DB is reachable
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except Exception as exc:
        logger.warning(
            "Database unavailable at startup (%r). Public endpoints remain operational; auth/household routes require PostgreSQL.",
            exc,
        )
    yield
    # Shutdown: Dispose DB connection pool
    await engine.dispose()


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="VAYU: Urban Air Quality, Indoor Air Risk & Clean Routine Engine for Indian Families",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS Middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Attach baseline HTTP security headers to all responses."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


# Mount API Routers
app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(household.router, prefix=settings.API_V1_STR)
app.include_router(env.router, prefix=settings.API_V1_STR)
app.include_router(iaq.router, prefix=settings.API_V1_STR)
app.include_router(routine.router, prefix=settings.API_V1_STR)
app.include_router(chat.router, prefix=settings.API_V1_STR)
app.include_router(community.router, prefix=settings.API_V1_STR)


@app.get("/api/health", tags=["Health"])
async def health_check():
    """Health check endpoint confirming API status."""
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": "1.0.0",
    }
