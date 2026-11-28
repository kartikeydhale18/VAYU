from collections import OrderedDict
from datetime import datetime, timezone, timedelta
import logging
from typing import Dict, Any, Tuple, Optional, List
import httpx
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

logger = logging.getLogger("vayu.env")

from backend.app.core.config import settings
from backend.app.core.constants import (
    CPCB_SUB_INDEX_RANGES,
    CPCB_PM25_BREAKPOINTS,
    CPCB_PM10_BREAKPOINTS,
    CPCB_CATEGORIES,
)
from backend.app.models.user import AQICache

# Global shared AsyncClient for Open-Meteo connection pooling
_http_client: Optional[httpx.AsyncClient] = None

# Bounded L1 in-memory grid cache: (grid_lat, grid_lon) -> (fetched_at_utc, payload)
_MAX_MEMORY_CACHE_ENTRIES = 256
_memory_aqi_cache: OrderedDict[Tuple[float, float], Tuple[datetime, Dict[str, Any]]] = OrderedDict()


def _set_memory_cache(
    cache_key: Tuple[float, float],
    timestamp_utc: datetime,
    payload: Dict[str, Any],
) -> None:
    """
    Store entry in bounded LRU L1 cache without overwriting a newer timestamp.
    Expired entries are retained up to capacity so they remain available for outage fallback.
    """
    existing = _memory_aqi_cache.get(cache_key)
    if existing and existing[0] > timestamp_utc:
        return

    _memory_aqi_cache[cache_key] = (timestamp_utc, payload)
    _memory_aqi_cache.move_to_end(cache_key)
    while len(_memory_aqi_cache) > _MAX_MEMORY_CACHE_ENTRIES:
        _memory_aqi_cache.popitem(last=False)


def get_http_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(timeout=httpx.Timeout(settings.OPEN_METEO_TIMEOUT_SECONDS))
    return _http_client


def _interpolate_sub_index(
    concentration: float,
    breakpoints: List[Tuple[float, float]],
    index_ranges: List[Tuple[int, int]] = CPCB_SUB_INDEX_RANGES
) -> int:
    """
    Calculate sub-index using official CPCB linear interpolation formula:
    Ip = [(I_hi - I_lo) / (B_hi - B_lo)] * (Cp - B_lo) + I_lo
    """
    if concentration <= 0.0:
        return 0

    # Handle concentrations exceeding the top breakpoint (> 500 ug/m3)
    max_b_lo, max_b_hi = breakpoints[-1]
    if concentration >= max_b_hi:
        return 500

    for (b_lo, b_hi), (i_lo, i_hi) in zip(breakpoints, index_ranges):
        if b_lo <= concentration <= b_hi:
            sub_index = ((i_hi - i_lo) / (b_hi - b_lo)) * (concentration - b_lo) + i_lo
            return int(round(sub_index))

    # If it falls slightly above the range
    return 500


def calculate_cpcb_naqi(pm25: float, pm10: float) -> Dict[str, Any]:
    """
    Deterministically calculate Indian CPCB NAQI from PM2.5 and PM10 concentrations (ug/m3).
    Overall AQI is the maximum of the sub-indices, with dominant pollutant identified.
    """
    pm25_sub = _interpolate_sub_index(pm25, CPCB_PM25_BREAKPOINTS)
    pm10_sub = _interpolate_sub_index(pm10, CPCB_PM10_BREAKPOINTS)

    if pm25_sub >= pm10_sub:
        naqi = pm25_sub
        dominant = "PM2.5"
    else:
        naqi = pm10_sub
        dominant = "PM10"

    # Clamp AQI between 0 and 500
    naqi = max(0, min(500, naqi))

    # Determine Category
    if naqi <= 50:
        category = "Good"
    elif naqi <= 100:
        category = "Satisfactory"
    elif naqi <= 200:
        category = "Moderate"
    elif naqi <= 300:
        category = "Poor"
    elif naqi <= 400:
        category = "Very Poor"
    else:
        category = "Severe"

    meta = CPCB_CATEGORIES[category]
    severe_smog = naqi > 400

    return {
        "cpcb_naqi": naqi,
        "pm25_sub_index": pm25_sub,
        "pm10_sub_index": pm10_sub,
        "dominant_pollutant": dominant,
        "category": category,
        "color": meta["color"],
        "badge_class": meta["badge_class"],
        "health_impact": meta["health_impact"],
        "severe_smog": severe_smog,
    }


def get_demo_smog_data(lat: float, lon: float) -> Dict[str, Any]:
    """Generates simulated Severe Smog payload for demonstration and testing."""
    now_iso = datetime.now(timezone.utc).isoformat()
    mock_hourly = []
    current_hour = datetime.now(timezone.utc).hour
    
    for h in range(24):
        # Severe smog profile: peaks in morning/night inversions (350+), dips slightly at 2 PM (220)
        h_pm25 = 340.0 if (h < 11 or h > 18) else 230.0
        h_pm10 = h_pm25 * 1.5
        h_naqi = calculate_cpcb_naqi(h_pm25, h_pm10)["cpcb_naqi"]
        mock_hourly.append({
            "time": f"{h:02d}:00",
            "pm25": h_pm25,
            "pm10": h_pm10,
            "predicted_naqi": h_naqi
        })

    return {
        "grid_lat": round(lat, 2),
        "grid_lon": round(lon, 2),
        "cpcb_naqi": 435,
        "category": "Severe",
        "dominant_pollutant": "PM2.5",
        "color": CPCB_CATEGORIES["Severe"]["color"],
        "badge_class": CPCB_CATEGORIES["Severe"]["badge_class"],
        "health_impact": CPCB_CATEGORIES["Severe"]["health_impact"],
        "severe_smog": True,
        "is_demo": True,
        "is_stale": False,
        "from_cache": False,
        "raw_pollutants": {
            "pm2_5": 320.0,
            "pm10": 460.0,
            "nitrogen_dioxide": 85.0
        },
        "hourly_forecast": mock_hourly,
        "updated_at": now_iso
    }


async def get_live_aqi(
    lat: float,
    lon: float,
    demo_smog: bool = False,
    db: Optional[AsyncSession] = None
) -> Dict[str, Any]:
    """
    Retrieve live CPCB NAQI for coordinates with 2-decimal grid caching.
    """
    grid_lat = round(lat, 2)
    grid_lon = round(lon, 2)

    # 1. Check Demo Smog Override
    if demo_smog and settings.DEMO_SMOG_ENABLED:
        return get_demo_smog_data(grid_lat, grid_lon)

    now_utc = datetime.now(timezone.utc)
    cache_cutoff = now_utc - timedelta(minutes=settings.AQI_CACHE_TTL_MINUTES)
    cache_key = (grid_lat, grid_lon)

    # 1b. Check L1 In-Memory Grid Cache (<1ms, avoids DB & network round-trips)
    mem_entry = _memory_aqi_cache.get(cache_key)
    expired_mem_ts: Optional[datetime] = None
    expired_mem_payload: Optional[Dict[str, Any]] = None
    if mem_entry:
        if mem_entry[0] > cache_cutoff:
            _memory_aqi_cache.move_to_end(cache_key)
            return {**mem_entry[1], "from_cache": True}
        expired_mem_ts, expired_mem_payload = mem_entry

    # 2. Check Database Grid Cache
    cached_record: Optional[AQICache] = None
    db_reachable = db is not None
    if db is not None:
        try:
            result = await db.execute(
                select(AQICache).where(
                    AQICache.grid_lat == grid_lat,
                    AQICache.grid_lon == grid_lon
                )
            )
            cached_record = result.scalar_one_or_none()
            if cached_record and cached_record.updated_at.replace(tzinfo=timezone.utc) > cache_cutoff:
                cpcb_res = calculate_cpcb_naqi(
                    float(cached_record.raw_pollutants.get("pm2_5", 0.0)),
                    float(cached_record.raw_pollutants.get("pm10", 0.0))
                )
                db_updated_utc = cached_record.updated_at.replace(tzinfo=timezone.utc)
                payload = {
                    "grid_lat": grid_lat,
                    "grid_lon": grid_lon,
                    "cpcb_naqi": cached_record.cpcb_naqi,
                    "category": cpcb_res["category"],
                    "dominant_pollutant": cached_record.dominant_pollutant,
                    "color": cpcb_res["color"],
                    "badge_class": cpcb_res["badge_class"],
                    "health_impact": cpcb_res["health_impact"],
                    "severe_smog": cached_record.severe_smog,
                    "is_demo": False,
                    "is_stale": False,
                    "from_cache": True,
                    "raw_pollutants": cached_record.raw_pollutants,
                    "hourly_forecast": cached_record.hourly_forecast,
                    "updated_at": cached_record.updated_at.isoformat(),
                }
                _set_memory_cache(cache_key, db_updated_utc, payload)
                return payload
        except Exception as exc:
            # Skip DB upsert later if DB/driver fails or cached row is malformed
            logger.warning("AQI DB cache read failed (%r); falling back to upstream.", exc)
            db_reachable = False

    # 3. Call Open-Meteo Air Quality API (timezone=auto returns local city time)
    url = (
        f"{settings.OPEN_METEO_AQI_URL}?"
        f"latitude={grid_lat}&longitude={grid_lon}"
        f"&current=pm10,pm2_5,nitrogen_dioxide"
        f"&hourly=pm2_5,pm10&forecast_days=2&timezone=auto"
    )

    client = get_http_client()
    try:
        response = await client.get(url)
        response.raise_for_status()
        data = response.json()

        current = data.get("current", {})
        pm25 = float(current.get("pm2_5", 45.0))
        pm10 = float(current.get("pm10", 80.0))

        cpcb_res = calculate_cpcb_naqi(pm25, pm10)

        # Build hourly forecast points
        hourly = data.get("hourly", {})
        times = hourly.get("time", [])[:24]
        h_pm25_list = hourly.get("pm2_5", [])[:24]
        h_pm10_list = hourly.get("pm10", [])[:24]

        hourly_forecast: List[Dict[str, Any]] = []
        for t, p25, p10 in zip(times, h_pm25_list, h_pm10_list):
            p25_val = float(p25) if p25 is not None else pm25
            p10_val = float(p10) if p10 is not None else pm10
            h_naqi = calculate_cpcb_naqi(p25_val, p10_val)["cpcb_naqi"]
            hour_str = t.split("T")[-1] if "T" in t else t
            hourly_forecast.append({
                "time": hour_str,
                "pm25": p25_val,
                "pm10": p10_val,
                "predicted_naqi": h_naqi
            })

        result_payload = {
            "grid_lat": grid_lat,
            "grid_lon": grid_lon,
            "cpcb_naqi": cpcb_res["cpcb_naqi"],
            "category": cpcb_res["category"],
            "dominant_pollutant": cpcb_res["dominant_pollutant"],
            "color": cpcb_res["color"],
            "badge_class": cpcb_res["badge_class"],
            "health_impact": cpcb_res["health_impact"],
            "severe_smog": cpcb_res["severe_smog"],
            "is_demo": False,
            "is_stale": False,
            "from_cache": False,
            "raw_pollutants": {
                "pm2_5": pm25,
                "pm10": pm10,
                "nitrogen_dioxide": float(current.get("nitrogen_dioxide", 0.0))
            },
            "hourly_forecast": hourly_forecast,
            "updated_at": now_utc.isoformat(),
        }

        # 4. Upsert into aqi_cache (only if DB was reachable) and L1 memory cache
        _set_memory_cache(cache_key, now_utc, result_payload)
        if db is not None and db_reachable:
            try:
                if cached_record:
                    cached_record.raw_pollutants = result_payload["raw_pollutants"]
                    cached_record.hourly_forecast = result_payload["hourly_forecast"]
                    cached_record.cpcb_naqi = result_payload["cpcb_naqi"]
                    cached_record.dominant_pollutant = result_payload["dominant_pollutant"]
                    cached_record.severe_smog = result_payload["severe_smog"]
                    cached_record.updated_at = now_utc
                else:
                    new_cache = AQICache(
                        grid_lat=grid_lat,
                        grid_lon=grid_lon,
                        raw_pollutants=result_payload["raw_pollutants"],
                        hourly_forecast=result_payload["hourly_forecast"],
                        cpcb_naqi=result_payload["cpcb_naqi"],
                        dominant_pollutant=result_payload["dominant_pollutant"],
                        severe_smog=result_payload["severe_smog"],
                        updated_at=now_utc
                    )
                    db.add(new_cache)
                await db.commit()
            except Exception as exc:
                logger.warning("AQI DB cache write failed (%r); rolling back and returning live payload.", exc)
                await db.rollback()

        return result_payload

    except Exception as exc:
        # 5. Outage Fallback: Serve newest stale observation across DB and expired L1 cache
        db_stale_ts = cached_record.updated_at.replace(tzinfo=timezone.utc) if cached_record is not None else None
        if expired_mem_payload is not None and (
            db_stale_ts is None or (expired_mem_ts is not None and expired_mem_ts >= db_stale_ts)
        ):
            return {
                **expired_mem_payload,
                "is_stale": True,
                "from_cache": True,
            }

        if cached_record is not None:
            cpcb_res = calculate_cpcb_naqi(
                float(cached_record.raw_pollutants.get("pm2_5", 0.0)),
                float(cached_record.raw_pollutants.get("pm10", 0.0))
            )
            return {
                "grid_lat": grid_lat,
                "grid_lon": grid_lon,
                "cpcb_naqi": cached_record.cpcb_naqi,
                "category": cpcb_res["category"],
                "dominant_pollutant": cached_record.dominant_pollutant,
                "color": cpcb_res["color"],
                "badge_class": cpcb_res["badge_class"],
                "health_impact": cpcb_res["health_impact"],
                "severe_smog": cached_record.severe_smog,
                "is_demo": False,
                "is_stale": True,
                "from_cache": True,
                "raw_pollutants": cached_record.raw_pollutants,
                "hourly_forecast": cached_record.hourly_forecast,
                "updated_at": cached_record.updated_at.isoformat(),
            }
        
        # Fallback baseline when completely offline with zero cache
        fallback_res = calculate_cpcb_naqi(55.0, 95.0)
        return {
            "grid_lat": grid_lat,
            "grid_lon": grid_lon,
            "cpcb_naqi": fallback_res["cpcb_naqi"],
            "category": fallback_res["category"],
            "dominant_pollutant": fallback_res["dominant_pollutant"],
            "color": fallback_res["color"],
            "badge_class": fallback_res["badge_class"],
            "health_impact": fallback_res["health_impact"],
            "severe_smog": False,
            "is_demo": False,
            "is_stale": True,
            "from_cache": False,
            "raw_pollutants": {"pm2_5": 55.0, "pm10": 95.0, "nitrogen_dioxide": 20.0},
            "hourly_forecast": [],
            "updated_at": now_utc.isoformat(),
        }
