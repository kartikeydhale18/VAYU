---
updated: 2026-11-23T00:15:00+05:30
---

# Project State

## Current Position

**Milestone:** V1 MVP
**Phase:** 1 - Foundation, Auth & Live CPCB AQI Engine
**Status:** executing
**Plan:** 01-02-PLAN.md (Next up)

## Last Action

- Completed **Plan 1.1**:
  - Implemented `.gitignore` to protect `.planning/`, `.env`, `.gemini/`, caches, and secrets.
  - Initialized Git repository with initial clean commit.
  - Implemented FastAPI backend architecture, Pydantic settings, and official CPCB breakpoints in `core/constants.py`.
  - Authored PostgreSQL DDL `backend/app/db/schema.sql` covering all entities.
  - Built JWT auth endpoints (`/register`, `/login`, `/me`) and household profile CRUD endpoints (`/household`, `/household/members`).
  - Verified route mounting and security hashing/token generation.
  - Committed as `feat(auth): scaffold backend, postgres schema, cpcb constants, jwt auth and household crud`.

## Next Steps

1. Execute **Plan 1.2**: Implement `env_service.py` with Open-Meteo async client, 2-decimal grid caching, and CPCB NAQI calculation with severe smog trigger.
2. Execute **Plan 1.3**: Scaffold mobile-first React SPA with Vite, Tailwind CSS, Lucide icons, Auth views, and 90-sec Onboarding wizard.
3. Execute **Plan 1.4**: Build Dashboard v0 displaying live CPCB NAQI badge, severe smog banner, and run end-to-end integration verification.

## Active Decisions

| Decision | Choice | Made | Affects |
|----------|--------|------|---------|
| Frontend Stack | React + Vite + Tailwind CSS + Lucide + TanStack Query | 2026-11-22 | Phase 1–5 UI |
| Backend Framework | FastAPI + Pydantic v2 + httpx | 2026-11-22 | Phase 1–5 API |
| Database & Caching | PostgreSQL with `aqi_cache` table (skip Redis) | 2026-11-22 | Phase 1 & 4 |
| External Weather/AQI | Open-Meteo API with local CPCB NAQI formula | 2026-11-22 | Phase 1, 2, 3 |
| Grid Cache Granularity | 2 decimal places (~1.1 km) with 30–45 min TTL | 2026-11-22 | Phase 1 env service |
| AI Integration | Gemini / Groq with SSE streaming & Pydantic tools | 2026-11-22 | Phase 3 |
| Cloud Hosting | Vercel (Frontend) + Render (Backend) + Supabase/Neon (DB) | 2026-11-22 | Phase 5 Deploy |

## Blockers

*None currently.* Ready to begin Phase 1 execution.

## Concerns

- Open-Meteo hourly PM2.5 API timeout fallback must be verified early to ensure resilience when offline.
- Mobile viewport (`360px`) padding must be enforced from the start so the bottom-right FAB never obscures checklist elements.
