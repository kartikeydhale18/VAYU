-- PostgreSQL DDL for VAYU Platform (MVP)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    hashed_password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Households Table
CREATE TABLE IF NOT EXISTS households (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city VARCHAR(100) NOT NULL,
    pin_code VARCHAR(10) NOT NULL,
    latitude DECIMAL(9, 6) NOT NULL,
    longitude DECIMAL(9, 6) NOT NULL,
    micro_env_tags JSONB DEFAULT '[]'::jsonb,
    floor_level VARCHAR(50) DEFAULT 'mid',
    cooking_fuel VARCHAR(50) DEFAULT 'lpg',
    has_exhaust BOOLEAN DEFAULT true,
    cooling_type VARCHAR(50) DEFAULT 'ceiling_fan',
    has_air_purifier BOOLEAN DEFAULT false,
    purifier_cadr DECIMAL(8, 2) DEFAULT 0.0,
    room_volume_m3 DECIMAL(8, 2) DEFAULT 45.0,
    budget_tier VARCHAR(50) DEFAULT 'budget',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_household UNIQUE (user_id)
);

-- 3. Family Members Roster
CREATE TABLE IF NOT EXISTS family_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    label VARCHAR(100) NOT NULL,
    age_group VARCHAR(50) NOT NULL,
    sensitivities JSONB DEFAULT '[]'::jsonb,
    primary_commute VARCHAR(50) DEFAULT 'walk_bicycle',
    daily_distance_km DECIMAL(6, 2) DEFAULT 0.0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. 2-Decimal Grid AQI Cache (Replaces Redis)
CREATE TABLE IF NOT EXISTS aqi_cache (
    grid_lat DECIMAL(5, 2) NOT NULL,
    grid_lon DECIMAL(5, 2) NOT NULL,
    raw_pollutants JSONB NOT NULL,
    hourly_forecast JSONB NOT NULL,
    cpcb_naqi INT NOT NULL,
    dominant_pollutant VARCHAR(50) NOT NULL,
    severe_smog BOOLEAN DEFAULT false,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (grid_lat, grid_lon)
);

-- 5. Base Routines (Template per Household)
CREATE TABLE IF NOT EXISTS base_routines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    time_slot VARCHAR(50) NOT NULL,
    task_title VARCHAR(255) NOT NULL,
    target_member_id UUID REFERENCES family_members(id) ON DELETE SET NULL,
    is_indoor BOOLEAN DEFAULT false,
    default_alternative VARCHAR(255),
    impact_factor JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Daily Routines (Idempotently Cloned per Date)
CREATE TABLE IF NOT EXISTS daily_routines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_household_date UNIQUE (household_id, date)
);

-- 7. Action & Impact Logs
CREATE TABLE IF NOT EXISTS action_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    task_title VARCHAR(255) NOT NULL,
    chosen_alternative VARCHAR(255),
    co2_saved_kg DECIMAL(8, 3) DEFAULT 0.0,
    inr_saved DECIMAL(8, 2) DEFAULT 0.0,
    cigarettes_avoided DECIMAL(6, 2) DEFAULT 0.0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Community Reports (Scoped to PIN Code, 6-hr query cutoff)
CREATE TABLE IF NOT EXISTS community_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    pin_code VARCHAR(10) NOT NULL,
    hazard_type VARCHAR(50) NOT NULL,
    landmark_note VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Composite Index for Fast Hyper-Local 6-Hour Queries
CREATE INDEX IF NOT EXISTS idx_community_pin_time ON community_reports(pin_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_action_logs_household ON action_logs(household_id, created_at DESC);
