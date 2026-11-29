import React, { useRef, useState } from 'react';
import { Camera, Loader2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';

interface SkyCheckResult {
  classification: 'clean_fog' | 'toxic_smog' | 'smog_mixed_fog';
  headline: string;
  advice: string;
  is_safe_air: boolean;
  live_pm25: number;
  live_naqi: number;
  visual_note?: string | null;
  used_ai: boolean;
}

interface CheckMySkyCardProps {
  lat: number;
  lon: number;
  city: string;
}

async function compressImageToBase64(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image format'));
    image.src = dataUrl;
  });

  const maxWidth = 640;
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return dataUrl;
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export const CheckMySkyCard: React.FC<CheckMySkyCardProps> = ({ lat, lon, city }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SkyCheckResult | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const compressed = await compressImageToBase64(file);
      const res = await api.post<SkyCheckResult>('/env/sky-check', {
        image_base64: compressed,
        mime_type: 'image/jpeg',
        lat,
        lon,
      });
      setResult(res.data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Could not analyze sky photo right now. Please try another JPEG/PNG photo.'));
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <section
      aria-label="Check My Sky Fog vs Smog Classifier"
      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-5 sm:p-6 space-y-4 shadow-sm dark:shadow-none"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400">
            Fog vs. Smog Cross-Check · {city}
          </span>
          <h3 className="text-base font-bold text-slate-950 dark:text-white mt-0.5">
            Check My Sky
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Upload a sky photo — compressed on-device (~50 KB) and cross-checked with live PM2.5 so toxic smog isn&apos;t mistaken for morning fog.
          </p>
        </div>

        <div>
          <input
            ref={inputRef}
            id="sky-photo-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={handleFileChange}
            className="sr-only"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 text-xs font-semibold disabled:opacity-50 transition shrink-0"
          >
            {loading ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Camera aria-hidden="true" className="h-4 w-4" />}
            {loading ? 'Analyzing Sky…' : 'Check My Sky'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-400/30 dark:text-red-300 text-xs">
          {error}
        </div>
      )}

      {result && (
        <div
          className={`p-4 rounded-xl border space-y-1.5 ${
            result.is_safe_air
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-100'
              : 'bg-amber-50 border-amber-200 text-amber-950 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
            {result.is_safe_air ? (
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert aria-hidden="true" className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
            <span>{result.headline}</span>
          </div>
          <p className="text-xs leading-relaxed opacity-90">{result.advice}</p>
          {result.visual_note && (
            <p className="text-[11px] font-mono opacity-75">Visual cue: {result.visual_note}</p>
          )}
        </div>
      )}
    </section>
  );
};

export default CheckMySkyCard;
