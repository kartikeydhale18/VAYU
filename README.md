# VAYU — Urban Air Quality, Indoor Risk & Clean Routine Engine

> Built for the **PromptWar Virtual Hackathon** by **Hack2Skill**  
> **Live App:** https://vayu-airguard.vercel.app

**VAYU** helps Indian families navigate urban air pollution with **actionable, medically grounded daily decisions** instead of raw AQI numbers—combining official Indian CPCB NAQI math, indoor air-risk scoring, WRI India emission/cost savings, a Hinglish Dual-LLM coach, and PIN-code community hazard alerts.

---

## 1. Chosen Vertical

**ClimateTech, Sustainability & Urban Public Health (Indian Residential Air Quality)**  
Indian cities experience severe winter inversion and episodic smog (`NAQI > 400`), yet existing AQI apps stop at showing a single number. VAYU bridges the gap between atmospheric data and household behavior—tailored to Indian cooking (`tadka`, LPG/biomass), floor levels, N95 mask sizing, and daily commutes.

---

## 2. Approach & Logic

VAYU separates **deterministic calculations** from **conversational AI**:

1. **Deterministic Environmental & Health Engine (Zero LLM Hallucination)**
   - **CPCB National AQI (0–500)**: Piecewise linear sub-index interpolation across PM2.5 and PM10 using official Central Pollution Control Board breakpoints, reporting the dominant pollutant and triggering **Severe Smog Emergency Mode** at `NAQI > 400`.
   - **Waking-Hours Safe Ventilation Window**: Scans the 24-hour Open-Meteo PM2.5 forecast within waking hours (`06:00–21:00`), selecting consecutive lowest-PM2.5 hours (`≤ 60 µg/m³` CPCB 24-hr NAAQS limit) and blocking window opening whenever any hour in the window exceeds `120 µg/m³`.
   - **Indoor Air Quality (IAQ) Risk Score (0–100)**: Combines outdoor infiltration (adjusted by floor level), deduplicated micro-environment tags (`main_road`, `construction_nearby`, `green_belt`, etc.), cooking fuel & kitchen exhaust, cooling ventilation type, and HEPA purifier Air Changes per Hour (`ACH = CADR / room_volume`).
   - **5 Impact Formulas**:
     1. Inhaled PM2.5 Dose (`µg`) with activity & mask filtration factors (`85%` reduction for fitted N95/FFP2)
     2. Berkeley Earth Cigarette Equivalents (`22 µg/m³ = 1 cigarette/24h`, scaled by exposure duration)
     3. Occupancy-Adjusted WRI India Commute `CO₂` Saved (`kg`)
     4. Purifier `ACH` (`CADR / volume_m3`)
     5. Occupancy-Adjusted Direct `INR` Commute Savings (`₹`)

2. **Dual-LLM Safety-First Assistant (`Gemini` + `Groq`)**
   - **Primary Generator**: Google Gemini (`gemini-3.1-flash-lite`) with 4 Pydantic-validated tools (`get_aqi_forecast`, `update_daily_routine`, `calculate_choice_impact`, `search_alternatives`).
   - **Safety & Grounding Critic**: Groq (`qwen/qwen3.8-27b`) audits drafts before streaming when tools run, severe smog is active, or vulnerable family members (asthma, seniors, children, pregnant) are present—blocking unsafe advice (e.g., outdoor jogging at NAQI 450).
   - **Automatic Failover**: If Gemini hits rate limits (`429`), errors, or timeouts, Groq (`qwen/qwen3.8-27b`) seamlessly takes over generation.

---

## 3. How the Solution Works

```text
React + Vite (Vercel HTTPS)
   │
   ▼
Caddy Reverse Proxy (:443 TLS, unbuffered SSE) ── Amazon EC2
   │
   ├──► FastAPI Backend (:8000 internal)
   │       ├── /api/v1/env/aqi       (Open-Meteo + L1/L2 45-min cache + Delhi Smog Demo)
   │       ├── /api/v1/iaq/*         (IAQ Risk Estimator & 5 Impact Formulas)
   │       ├── /api/v1/routines/*    (Daily Smog-Adapted Checklist & 7-Day Impact)
   │       ├── /api/v1/chat/stream   (Dual-LLM SSE Assistant in English & Hinglish)
   │       └── /api/v1/community/*   (6-hr PIN-Code Hazard Feed & Collective Impact)
   │
   └──► PostgreSQL 16 Container (:5432 internal, EBS encrypted volume)
```

### Detailed End-to-End Walkthrough

1. **Live Environmental & Caching Pipeline (`/api/v1/env/aqi`)**
   - Coordinates are rounded to a `0.05°` (`~5 km`) grid and checked against a bounded **L1 in-memory LRU cache** (`256` grids) and **L2 PostgreSQL `aqi_cache` table** (`45-minute` TTL).
   - On cache miss, FastAPI fetches live current + 48-hour hourly PM2.5/PM10 forecasts from Open-Meteo, computes CPCB NAQI sub-indices, and stores the result. If Open-Meteo times out or returns `5xx`, VAYU serves the newest stale observation with an amber `STALE FALLBACK` indicator so the dashboard never breaks.
   - Toggling **Sim Smog** activates the `NAQI 435` Delhi Smog Demo and triggers an automatic **High-AQI Safety Advisory modal** (`NAQI > 200`) with N95, window-sealing, and indoor-air guidance.

2. **24-Hour Dispersion & Safe Ventilation Window**
   - The frontend (`HeroAQI`) and backend (`routine_service`) scan the hourly forecast to find the cleanest consecutive waking-hour window (`06:00–21:00`) under `60 µg/m³`.
   - Adjacent clean hours within tolerance are automatically grouped (e.g., `2-hr` to `6-hr` clean windows), while any hour exceeding `120 µg/m³` blocks window opening and flips home ventilation to **"Keep Windows Sealed"**.

3. **90-Second Household Onboarding & Encrypted Profile (`/api/v1/household`)**
   - Users register with **Argon2id**-hashed passwords, receive an `HS256` JWT, and configure city/PIN, family members (infants, seniors, asthma/COPD/pregnant sensitivities), floor level, kitchen exhaust, cooling type, and HEPA CADR/room volume.
   - Sensitive JSON columns (`FamilyMember.sensitivities`, `Household.micro_env_tags`, `DailyRoutine.tasks`) are transparently encrypted at rest using **AES-256-GCM** (`EncryptedJSON`) before writing to PostgreSQL.

4. **Deterministic IAQ Risk & Daily Routine Engine (`/api/v1/iaq/*`, `/api/v1/routines/*`)**
   - Calculates a `0–100` Indoor Air Quality Risk score and surfaces the top zero-cost Indian home hacks (kitchen exhaust during `tadka`, wet-mopping instead of dry sweeping, door-gap sealing).
   - Clones the household's base tasks into `daily_routines` for the current IST date using row-level locking (`SELECT ... FOR UPDATE`), applying smog overrides when `NAQI > 400` and restoring original tasks when air quality recovers—while preserving completed/swapped statuses and logging `CO₂`, `₹`, and cigarette equivalents to `action_logs`.

5. **Dual-LLM Hinglish Assistant over SSE (`/api/v1/chat/stream`)**
   - Streams real-time status and response tokens to `/chat` (with `15 req/min` rate limiting and `AbortController` cleanup on navigation).
   - **Gemini (`gemini-3.1-flash-lite`)** decides whether to call any of the 4 Pydantic-validated tools (always injecting `household_id` from the verified JWT, never from LLM arguments).
   - **Groq (`qwen/qwen3.8-27b`)** acts as a fast **Safety & Grounding Critic** when tools are used, severe smog is active, or vulnerable members are present. If rejected, VAYU performs one automatic correction pass and re-verifies; if Gemini is unavailable (`429`/timeout), Groq seamlessly takes over generation.
   - Whenever `update_daily_routine` mutates a task, an SSE `routine_updated` event invalidates React Query caches so the dashboard updates live.

6. **PIN-Code Community Micro-Reports (`/api/v1/community/*`)**
   - Authenticated users can report local hazards (`garbage_burning`, `heavy_smog`, `construction_dust`, `traffic_choke`) with a `100-char` landmark note (stripped of all HTML tags and angle brackets).
   - Reports auto-expire after **6 hours** (filtered both on the server and live every `60s` in the browser) alongside a 7-day privacy-preserving neighborhood impact summary (`CO₂` avoided, `₹` saved, clean actions).

### Security & Accessibility
- **Authentication & Encryption**: Argon2id password hashing (with scrypt fallback), HS256 JWT tokens, and **AES-256-GCM** field-level encryption (`EncryptedJSON`) using a dedicated `DATA_ENCRYPTION_KEY` independent of `JWT_SECRET_KEY`.
- **Network & API Hardening**: Strict `CORS_ORIGINS`, security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`), internal-only PostgreSQL container networking, and AWS EBS volume encryption.
- **Accessibility**: WCAG keyboard tablist navigation (`ArrowLeft`/`ArrowRight` on desktop, `ArrowUp`/`ArrowDown` on vertical mobile drawer), `tabIndex={0}` tabpanel roots, focus-trapped modals, `aria-live="polite"` chat completion announcements, and a skip-to-content link.

---

## 4. Assumptions Made

- **Air Quality Data Resolution**: Live readings use Open-Meteo's air quality forecast at `0.05°` (`~5 km`) rounded grid coordinates, cached for `45` minutes in memory (L1) and PostgreSQL (L2) with stale-cache fallback during upstream outages.
- **CPCB Sub-Indices**: NAQI calculation uses PM2.5 and PM10 CPCB breakpoints (the primary urban winter smog drivers in India).
- **Ventilation & Waking Hours**: Safe ventilation windows prioritize waking hours (`06:00–21:00`) under the CPCB 24-hour NAAQS PM2.5 limit (`60 µg/m³`) and seal windows above `120 µg/m³`.
- **Health & Emission Equivalents**: Cigarette equivalence uses `22 µg/m³` PM2.5 per cigarette/day (Berkeley Earth approximation); commute `CO₂` and `INR` deltas use WRI India average urban emission factors.
- **Demo Mode & Ephemeral Reports**: The **Sim Smog** toggle simulates `NAQI 435` (`Delhi`) for testing severe-smog overrides; community micro-reports expire automatically after `6 hours`.

---

## 5. Local Development & Tests

### Backend (`FastAPI` + `pytest`)
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env   # Fill in DATABASE_URL, JWT_SECRET_KEY, DATA_ENCRYPTION_KEY, GEMINI_API_KEY, GROQ_API_KEY
uvicorn backend.app.main:app --reload --port 8000

# Run 56 automated backend tests (no external API keys required)
pytest -v
```

### Frontend (`React` + `Vite` + `Vitest`)
```bash
cd frontend
npm install
npm run dev

# Run 19 frontend tests, ESLint, and strict TypeScript production build
npm test
npm run lint
npm run build
```

---

## License

MIT License — see [`LICENSE`](LICENSE).
