export interface HourlyPoint {
  time: string;
  pm25: number;
  pm10: number;
  predicted_naqi: number;
}

export interface SafestWindow {
  startIdx: number;
  endIdx: number;
  durationHours: number;
  startTime: string;
  label: string;
  avgPm25: number;
}

export function formatTime12h(timeStr: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return timeStr;
  const hour24 = parseInt(match[1], 10);
  const mins = match[2];
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${mins} ${period}`;
}

function addOneHour(timeStr: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return timeStr;
  const nextHour = (parseInt(match[1], 10) + 1) % 24;
  return `${String(nextHour).padStart(2, '0')}:${match[2]}`;
}

function isWakingHour(timeStr: string): boolean {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return true;
  const h = parseInt(match[1], 10);
  return h >= 6 && h < 21;
}

function areConsecutiveHours(t1: string, t2: string): boolean {
  const m1 = /^(\d{1,2}):(\d{2})$/.exec(t1.trim());
  const m2 = /^(\d{1,2}):(\d{2})$/.exec(t2.trim());
  if (!m1 || !m2) return false;
  const h1 = parseInt(m1[1], 10);
  const h2 = parseInt(m2[1], 10);
  return (h1 + 1) % 24 === h2 && m1[2] === m2[2];
}

/**
 * Find the cleanest consecutive window (>= 2 hours) within waking hours (06:00 - 21:00),
 * expanding to adjacent waking hours within 15% (or 5 ug/m3) and CPCB safe limit (<= 60 ug/m3).
 * Returns null when insufficient or non-consecutive forecast data exists.
 */
export function findSafestTwoHourWindow(hourlyForecast: HourlyPoint[] | undefined): SafestWindow | null {
  if (!hourlyForecast || hourlyForecast.length < 2) {
    return null;
  }

  const limit = hourlyForecast.length - 1;
  let bestIdx = -1;
  let bestAvg = Infinity;

  // Prefer waking hours (06:00 - 21:00)
  for (let i = 0; i < limit; i++) {
    if (
      !isWakingHour(hourlyForecast[i].time) ||
      !isWakingHour(hourlyForecast[i + 1].time) ||
      !areConsecutiveHours(hourlyForecast[i].time, hourlyForecast[i + 1].time)
    ) {
      continue;
    }
    const avg = (hourlyForecast[i].pm25 + hourlyForecast[i + 1].pm25) / 2;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestIdx = i;
    }
  }

  // Fallback if supplied slice has no waking-hour consecutive pair
  const restrictWaking = bestIdx !== -1;
  if (bestIdx === -1) {
    for (let i = 0; i < limit; i++) {
      if (!areConsecutiveHours(hourlyForecast[i].time, hourlyForecast[i + 1].time)) {
        continue;
      }
      const avg = (hourlyForecast[i].pm25 + hourlyForecast[i + 1].pm25) / 2;
      if (avg < bestAvg) {
        bestAvg = avg;
        bestIdx = i;
      }
    }
  }

  if (bestIdx === -1) {
    return null;
  }

  let startIdx = bestIdx;
  let endIdx = bestIdx + 1;
  const tolerance = Math.max(5, bestAvg * 0.15);
  // CPCB India 24-hr NAAQS safe threshold for PM2.5 is 60 ug/m3
  const CPCB_SAFE_PM25 = 60;

  // Expand left/right across consecutive waking hours within tolerance and CPCB safe limit
  while (true) {
    const canLeft =
      startIdx > 0 &&
      areConsecutiveHours(hourlyForecast[startIdx - 1].time, hourlyForecast[startIdx].time) &&
      (!restrictWaking || isWakingHour(hourlyForecast[startIdx - 1].time)) &&
      hourlyForecast[startIdx - 1].pm25 <= CPCB_SAFE_PM25 &&
      hourlyForecast[startIdx - 1].pm25 <= bestAvg + tolerance;
    const canRight =
      endIdx < hourlyForecast.length - 1 &&
      areConsecutiveHours(hourlyForecast[endIdx].time, hourlyForecast[endIdx + 1].time) &&
      (!restrictWaking || isWakingHour(hourlyForecast[endIdx + 1].time)) &&
      hourlyForecast[endIdx + 1].pm25 <= CPCB_SAFE_PM25 &&
      hourlyForecast[endIdx + 1].pm25 <= bestAvg + tolerance;

    if (!canLeft && !canRight) break;
    if (canLeft && (!canRight || hourlyForecast[startIdx - 1].pm25 <= hourlyForecast[endIdx + 1].pm25)) {
      startIdx -= 1;
    } else {
      endIdx += 1;
    }
  }

  let sum = 0;
  for (let i = startIdx; i <= endIdx; i++) sum += hourlyForecast[i].pm25;
  const durationHours = endIdx - startIdx + 1;

  const rawStart = hourlyForecast[startIdx].time;
  const rawEnd = hourlyForecast[endIdx + 1]?.time ?? addOneHour(hourlyForecast[endIdx].time);
  const startTime = formatTime12h(rawStart);
  const endTime = formatTime12h(rawEnd);

  return {
    startIdx,
    endIdx,
    durationHours,
    startTime,
    label: `${startTime} – ${endTime}`,
    avgPm25: Math.round(sum / durationHours),
  };
}
