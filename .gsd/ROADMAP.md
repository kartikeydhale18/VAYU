---
milestone: V1 MVP
version: 1.0.0
updated: 2026-11-23
---

# Project Roadmap

> **Current Phase:** Phase 1 - Foundation, Auth & Live CPCB AQI Engine
> **Status:** ready-to-execute

## Must-Haves (from SPEC.md)

- [ ] CPCB NAQI Calculation & 2-decimal Open-Meteo AQI grid cache
- [ ] Severe Smog Alert & `?demo_smog=true` demo override
- [ ] 90-second Indian Household & Family Vulnerability Onboarding
- [ ] Deterministic IAQ 0–100 Risk Score & 5 Hardcoded Impact Math Formulas
- [ ] Base to Daily Routine Cloning with lowest-PM2.5 ventilation windows
- [ ] Curated Indian Sustainable Alternatives Catalog (25–40 items)
- [ ] Persistent bottom-right FAB to `/chat` with SSE token streaming
- [ ] 4 Pydantic-validated LLM tools with strict JWT `household_id` injection
- [ ] PIN-code Community Micro-Reports (6-hr TTL) + 7-Day Impact Counter
- [ ] Zero-cost production deployment (Render + Vercel + Supabase/Neon)

---

## Phases

### Phase 1: Foundation, Auth & Live CPCB AQI Engine
**Status:** 🔄 In Progress
**Objective:** Deliver a working vertical slice where a user signs up, completes household onboarding, and sees live Indian CPCB NAQI + Severe Smog alerts cached by location.
**Requirements:** FR-1, FR-2, NFR-5.1, NFR-5.4

**Plans:**
- [x] **Plan 1.1:** Backend Scaffold, PostgreSQL Schema, JWT Auth & Core Constants *(Wave 1)*
- [ ] **Plan 1.2:** Open-Meteo Client, 2-Decimal Lat/Lon AQI Caching & CPCB NAQI Engine *(Wave 2)*
- [ ] **Plan 1.3:** Mobile-First React Frontend Scaffold, Auth Views & 90-sec Onboarding Wizard *(Wave 2)*
- [ ] **Plan 1.4:** Dashboard v0 with Live CPCB NAQI Badge, Severe Smog Mode & Verification *(Wave 3)*

---

### Phase 2: Deterministic Core (IAQ, Impact Math, Routines & Alternatives)
**Status:** ⬜ Not Started
**Objective:** 100% of the app's math, indoor risk estimation, routine cloning, and product recommendations work locally in pure Python with zero LLM dependency.
**Depends on:** Phase 1
**Requirements:** FR-3, FR-4, FR-5, FR-6, NFR-5.6

**Plans:**
- [ ] **Plan 2.1:** IAQ Estimator (0–100) & 5 Impact Formulas with Comprehensive Pytest Suite *(Wave 1)*
- [ ] **Plan 2.2:** Routine Engine (Base→Daily Cloning, Forecast Ventilation Windows) & Alternatives Catalog *(Wave 2)*
- [ ] **Plan 2.3:** Frontend Routine Checklist, Impact Previews & Alternatives Browser *(Wave 3)*

---

### Phase 3: Unified AI Assistant (FAB → `/chat` + Tool Calling)
**Status:** ⬜ Not Started
**Objective:** A Hinglish-capable AI assistant accessible from any screen via FAB, streaming answers via SSE, running deterministic tools, and syncing routine state live.
**Depends on:** Phase 2
**Requirements:** FR-7, NFR-5.2, NFR-5.3, NFR-5.4

**Plans:**
- [ ] **Plan 3.1:** LLM Client, 4 Pydantic Tools, JWT Context Injection & SSE Streaming Endpoint *(Wave 1)*
- [ ] **Plan 3.2:** Persistent FAB, Full-Screen `/chat` UI with SSE Stream & Real-Time Query Invalidation *(Wave 2)*

---

### Phase 4: Community Layer (PIN-Code Micro-Reports & Collective Impact)
**Status:** ⬜ Not Started
**Objective:** Enable hyper-local neighborhood hazard sharing (6-hour auto-expiry) and 7-day aggregate pollution reduction stats scoped by PIN code.
**Depends on:** Phase 3
**Requirements:** FR-8, NFR-5.2, NFR-5.4

**Plans:**
- [ ] **Plan 4.1:** Backend Community Service (6-hr TTL Reports, XSS Sanitization & 7-Day Aggregations) *(Wave 1)*
- [ ] **Plan 4.2:** Frontend Community Tab (Quick-Report Modal, Live Feed & Collective Impact Counter) *(Wave 2)*

---

### Phase 5: Hardening, Accessibility & Free-Tier Deployment
**Status:** ⬜ Not Started
**Objective:** Linting, network degradation/timeout fallback tests, 360x800 mobile accessibility audit, and ₹0 production deployment to Render, Vercel, and Supabase.
**Depends on:** Phase 4
**Requirements:** NFR-5.1, NFR-5.2, NFR-5.5, NFR-5.6

**Plans:**
- [ ] **Plan 5.1:** Ruff/ESLint Quality Pass, Respx Fallback/Timeout Tests & Mobile a11y Audit *(Wave 1)*
- [ ] **Plan 5.2:** Production Docker/Build Config & Free-Tier Deployment Runbook *(Wave 2)*

---

## Progress Summary

| Phase | Description | Status | Plans | Complete |
|-------|-------------|--------|-------|----------|
| **Phase 1** | Foundation, Auth & Live CPCB AQI Engine | 🔄 In Progress | 0/4 | 0% |
| **Phase 2** | Deterministic Core (IAQ, Math, Routines) | ⬜ Not Started | 0/3 | 0% |
| **Phase 3** | Unified AI Assistant (FAB + Tools) | ⬜ Not Started | 0/2 | 0% |
| **Phase 4** | Community Layer & Collective Impact | ⬜ Not Started | 0/2 | 0% |
| **Phase 5** | Hardening, Accessibility & Deploy | ⬜ Not Started | 0/2 | 0% |
