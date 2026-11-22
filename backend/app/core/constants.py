"""
Official Indian CPCB NAQI Breakpoints, Categories, and Scientific Factors
Central Pollution Control Board (CPCB) India National Air Quality Index standards.
"""

from typing import Dict, List, Tuple

# CPCB NAQI Sub-Index Breakpoints: [I_low, I_high]
CPCB_SUB_INDEX_RANGES: List[Tuple[int, int]] = [
    (0, 50),       # Good
    (51, 100),     # Satisfactory
    (101, 200),    # Moderate
    (201, 300),    # Poor
    (301, 400),    # Very Poor
    (401, 500),    # Severe
]

# PM2.5 Concentration Breakpoints (ug/m3) corresponding to CPCB ranges
CPCB_PM25_BREAKPOINTS: List[Tuple[float, float]] = [
    (0.0, 30.0),      # Good (0 - 50)
    (30.1, 60.0),     # Satisfactory (51 - 100)
    (60.1, 90.0),     # Moderate (101 - 200)
    (90.1, 120.0),    # Poor (201 - 300)
    (120.1, 250.0),   # Very Poor (301 - 400)
    (250.1, 500.0),   # Severe (401 - 500)
]

# PM10 Concentration Breakpoints (ug/m3)
CPCB_PM10_BREAKPOINTS: List[Tuple[float, float]] = [
    (0.0, 50.0),      # Good (0 - 50)
    (51.0, 100.0),    # Satisfactory (51 - 100)
    (101.0, 250.0),   # Moderate (101 - 200)
    (251.0, 350.0),   # Poor (201 - 300)
    (351.0, 430.0),   # Very Poor (301 - 400)
    (431.0, 500.0),   # Severe (401 - 500)
]

# CPCB Category Metadata (colors, titles, health alerts)
CPCB_CATEGORIES: Dict[str, Dict] = {
    "Good": {
        "range": (0, 50),
        "color": "#10B981",  # emerald-500
        "health_impact": "Minimal impact on health.",
        "badge_class": "bg-emerald-100 text-emerald-800 border-emerald-300",
    },
    "Satisfactory": {
        "range": (51, 100),
        "color": "#84CC16",  # lime-500
        "health_impact": "Minor breathing discomfort to sensitive people.",
        "badge_class": "bg-lime-100 text-lime-800 border-lime-300",
    },
    "Moderate": {
        "range": (101, 200),
        "color": "#EAB308",  # yellow-500
        "health_impact": "Breathing discomfort to the people with lungs, asthma and heart diseases.",
        "badge_class": "bg-yellow-100 text-yellow-800 border-yellow-300",
    },
    "Poor": {
        "range": (201, 300),
        "color": "#F97316",  # orange-500
        "health_impact": "Breathing discomfort to most people on prolonged exposure.",
        "badge_class": "bg-orange-100 text-orange-800 border-orange-300",
    },
    "Very Poor": {
        "range": (301, 400),
        "color": "#EF4444",  # red-500
        "health_impact": "Respiratory illness on prolonged exposure.",
        "badge_class": "bg-red-100 text-red-800 border-red-300",
    },
    "Severe": {
        "range": (401, 500),
        "color": "#581C87",  # purple-900 / dark maroon
        "health_impact": "Affects healthy people and seriously impacts those with existing diseases. Severe Smog Mode triggered.",
        "badge_class": "bg-purple-900 text-white border-purple-950 font-bold",
    },
}

# WRI India Commute Emissions (g CO2 / km per vehicle)
COMMUTE_EMISSION_FACTORS_G_KM = {
    "petrol_2w": 34.0,       # 30-38 g/km
    "petrol_car": 150.0,     # 130-170 g/km
    "diesel_car": 140.0,     # 125-160 g/km
    "cng_auto": 75.0,        # 65-85 g/km
    "city_bus_per_pkm": 20.0,# 15-25 g/passenger-km
    "ev_2w_grid": 17.5,      # 15-20 g/km
    "ev_car_grid": 80.0,     # 70-90 g/km (0 g/km tailpipe)
    "metro_per_pkm": 8.0,    # 5-10 g/passenger-km
    "walk_bicycle": 0.0,
}

# Inhalation Rates (m3 / hr)
INHALATION_RATES_M3_HR = {
    "resting": 0.5,
    "walking_light_commute": 1.2,
    "running_cycling": 2.7,
}

# Mask Filtration Efficiency (PM2.5)
MASK_EFFICIENCY = {
    "none": 0.0,
    "cloth_surgical": 0.30,
    "fitted_n95_ffp2": 0.85,
}

# Berkeley Earth PM2.5 to Cigarette Equivalence (ug/m3 per cigarette)
BERKELEY_EARTH_CIGARETTE_PM25_FACTOR = 22.0
