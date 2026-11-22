---
updated: 2026-11-23T00:15:00+05:30
---

# Project State

## Current Position

**Milestone:** V1 MVP
**Phase:** 2 - Deterministic Core (IAQ, Impact Math, Routines & Alternatives)
**Status:** ready-to-execute
**Plan:** 02-01-PLAN.md (Next up)

## Last Action

- **Completed Phase 1 End-to-End**:
  - Implemented `.gitignore` protecting `.planning/`, `.env*`, `.gemini/`, `node_modules/`, `dist/`, and secrets.
  - Initialized Git repository with clean baseline commit.
  - Implemented Plan 1.1: Backend architecture, PostgreSQL schema (`backend/app/db/schema.sql`), CPCB breakpoints, and JWT Authentication + Household CRUD routers.
  - Implemented Plan 1.2: Deterministic CPCB NAQI calculation with linear sub-index interpolation, Open-Meteo async client, 2-decimal grid caching, and Severe Smog mode (`?demo_smog=true`).
  - Implemented Plan 1.3: Mobile-first React + Vite + Tailwind CSS SPA, Auth Context, Login/Register pages, and the 90-sec Household Onboarding Wizard.
  - Implemented Plan 1.4: Dashboard v0 with CPCB NAQI badge, Severe Smog emergency banner, and interactive demo toggle.
  - Successfully verified TypeScript compilation and production bundle build with zero errors.

## Next Steps

1. Execute **Plan 2.1**: Implement `iaq_service.py` (clamped 0–100 indoor risk score & Indian home hacks) and `impact_service.py` (5 formulas: Inhaled Dose, Berkeley Earth Cigarettes Avoided, WRI India CO2, Purifier ACH, and INR Savings) with a 100% passing `pytest` suite.
2. Execute **Plan 2.2**: Build Routine Service (Base→Daily idempotent cloning, 2-hour cleanest ventilation window finder) and seed `alternatives.json` with 25–40 Indian items.
3. Execute **Plan 2.3**: Build Frontend Routine Checklist, Impact Previews, and Alternatives Browser.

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
