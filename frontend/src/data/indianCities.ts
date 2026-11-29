export interface FamilyMemberForm {
  label: string;
  age_group: string;
  sensitivities: string[];
  primary_commute: string;
  daily_distance_km: number;
}

export const INDIAN_CITY_COORDS: Record<string, { lat: number; lon: number; pin: string }> = {
  pune: { lat: 18.5204, lon: 73.8567, pin: '411001' },
  delhi: { lat: 28.6139, lon: 77.209, pin: '110001' },
  'new delhi': { lat: 28.6139, lon: 77.209, pin: '110001' },
  mumbai: { lat: 19.076, lon: 72.8777, pin: '400001' },
  bengaluru: { lat: 12.9716, lon: 77.5946, pin: '560001' },
  bangalore: { lat: 12.9716, lon: 77.5946, pin: '560001' },
  chennai: { lat: 13.0827, lon: 80.2707, pin: '600001' },
  hyderabad: { lat: 17.385, lon: 78.4867, pin: '500001' },
  kolkata: { lat: 22.5726, lon: 88.3639, pin: '700001' },
  ahmedabad: { lat: 23.0225, lon: 72.5714, pin: '380001' },
  jaipur: { lat: 26.9124, lon: 75.7873, pin: '302001' },
  lucknow: { lat: 26.8467, lon: 80.9462, pin: '226001' },
};

export async function resolveCityCoordinates(
  cityName: string,
  fallbackLat: number,
  fallbackLon: number
): Promise<{ lat: number; lon: number }> {
  const key = cityName.trim().toLowerCase();
  if (INDIAN_CITY_COORDS[key]) {
    return { lat: INDIAN_CITY_COORDS[key].lat, lon: INDIAN_CITY_COORDS[key].lon };
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName.trim())}&count=1&countryCode=IN`,
      { signal: controller.signal }
    );
    if (res.ok) {
      const data = (await res.json()) as { results?: Array<{ latitude: number; longitude: number }> };
      const first = data.results?.[0];
      if (first && Number.isFinite(first.latitude) && Number.isFinite(first.longitude)) {
        return { lat: first.latitude, lon: first.longitude };
      }
    }
  } catch {
    // Fall back to existing coordinates if geocoding lookup fails or times out
  } finally {
    clearTimeout(timeoutId);
  }
  return { lat: fallbackLat, lon: fallbackLon };
}
