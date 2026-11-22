# SPEC.md — Project Specification

> **Status**: `FINALIZED`
>
> ⚠️ **Planning Lock**: Spec finalized based on `.planning/SRS.md` and `.planning/Tech_Stack.txt`. Ready for phase execution.

## Vision
A mobile-first web application designed specifically for Indian families and local communities to navigate severe urban winter smog and air pollution. The platform bridges live environmental science (CPCB NAQI, Open-Meteo data) with culturally grounded, actionable daily routines, Indian-home indoor air quality (IAQ) hacks, INR-budget sustainable alternatives, deterministic health/cost/emission math, and a unified Hinglish-capable AI assistant.

---

## Goals
1. **Live Indian CPCB NAQI Engine**: Deterministic calculation of Indian National AQI (0–500) from raw Open-Meteo pollutant data with 2-decimal (~1.1 km) grid caching in PostgreSQL and Severe Smog Mode (`NAQI > 400` or `?demo_smog=true`).
2. **Household & Vulnerability Profile**: 90-second onboarding wizard capturing Indian indoor pollution sources (tadka, agarbatti, mosquito coils) and multi-member family vulnerability rosters (infants, seniors, asthma/COPD).
3. **Deterministic Core & Impact Math**: Pure Python implementation with 100% pytest coverage for IAQ risk score (0–100) and 5 impact formulas (inhaled PM2.5 dose, cigarette equivalents, WRI India CO2 transit emissions, air purifier ACH sizing, and INR savings).
4. **Dynamic Routine Engine & Indian Alternatives**: Base schedule to daily schedule cloning with 24-hour lowest-PM2.5 ventilation windows and 25–40 curated Indian product alternatives (N95 masks, DIY Corsi-Rosenthal boxes, induction stoves).
5. **Unified AI Assistant (FAB → `/chat`)**: Persistent bottom-right floating action button navigating to `/chat?from=<screen>`, streaming Hinglish/English answers via SSE with 4 Pydantic-validated tool calls and automatic frontend cache invalidation.
6. **Community Hazard Layer**: Scoped 6-hour TTL PIN-code micro-reports (garbage burning, heavy smog, construction dust, traffic choke) and 7-day neighborhood collective impact counters without personal data leakage.
7. **Zero-Cost Production Deployment**: Production readiness at ₹0/month leveraging FastAPI on Render/Railway, React + Vite on Vercel/Netlify, and PostgreSQL on Supabase/Neon.

---

## Non-Goals (Out of Scope for V1 MVP)
- Push notifications, WhatsApp alerts, or SMS/email broadcast systems.
- Competitive social leaderboards, gamified badges, or daily streak freezes.
- 30-day historical charting and trend visualization libraries.
- Physical IoT hardware sensor integrations or proprietary Bluetooth monitors.
- LLM generation of math or AQI numbers (all math is strictly deterministic Python).

---

## Constraints & Architecture Decisions
- **Frontend**: React + Vite + Tailwind CSS + Lucide Icons + TanStack Query (SPA compiled to static assets; mobile-first `360px–1440px`).
- **Backend**: FastAPI + Pydantic v2 + httpx (stateless REST JSON API + Server-Sent Events).
- **Database & Cache**: PostgreSQL with JSONB columns. Eliminates Redis overhead by using a dedicated `aqi_cache` table with 30–45 minute TTL.
- **External AQI Source**: Open-Meteo Air Quality & Weather API (no API key required, 99.9% uptime, 24-hour hourly PM2.5 forecasts for any Indian lat/long).
- **AI / LLM**: Gemini API or Groq (Free Tier) with Pydantic tool definitions. JWT-verified `household_id` injection to prevent parameter tampering.
- **Security & Privacy**: bcrypt password hashing, JWT in HTTP headers, strict CORS, HTML sanitization on community notes, 500-char chat limit, 15 req/min rate limit.

---

## Success Criteria
- [ ] Dashboard reloads within 30 minutes hit `aqi_cache` with zero duplicate Open-Meteo external calls.
- [ ] `?demo_smog=true` instantly triggers high-contrast Severe Smog Mode UI.
- [ ] 100% pytest pass rate across CPCB NAQI boundaries, IAQ risk score clamping (0–100), and all 5 impact formulas.
- [ ] Swapping or marking routine items updates weekly CO2, ₹ saved, and cigarettes avoided immediately on the Dashboard.
- [ ] Natural language routine edits in Hinglish via `/chat` commit to PostgreSQL and reflect on the Routine screen without manual page refresh.
- [ ] Community reports older than 6 hours automatically filter out, and user input is sanitized against XSS.
- [ ] Responsive design passes 360x800 viewport audit with zero horizontal scroll and WCAG AA contrast.
- [ ] Full end-to-end smoke test succeeds on a mobile device over cellular data.

---

*Last updated: 2026-11-23*
