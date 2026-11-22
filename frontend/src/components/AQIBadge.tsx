import React from 'react';
import { ShieldAlert, AlertTriangle, CheckCircle, Info, Wind } from 'lucide-react';

interface AQIBadgeProps {
  naqi: number;
  category: string;
  dominantPollutant: string;
  updatedAt?: string;
}

export const AQIBadge: React.FC<AQIBadgeProps> = ({
  naqi,
  category,
  dominantPollutant,
  updatedAt,
}) => {
  const getCategoryTheme = () => {
    switch (category) {
      case 'Good':
        return {
          bg: 'bg-emerald-500',
          text: 'text-emerald-950',
          border: 'border-emerald-600',
          badge: 'bg-emerald-100 text-emerald-800',
          icon: CheckCircle,
          advice: 'Clean air. Ideal for outdoor exercise and cross-ventilation.',
        };
      case 'Satisfactory':
        return {
          bg: 'bg-lime-500',
          text: 'text-lime-950',
          border: 'border-lime-600',
          badge: 'bg-lime-100 text-lime-800',
          icon: Info,
          advice: 'Minor sensitivity. Sensitive children may experience slight cough.',
        };
      case 'Moderate':
        return {
          bg: 'bg-yellow-500',
          text: 'text-yellow-950',
          border: 'border-yellow-600',
          badge: 'bg-yellow-100 text-yellow-800',
          icon: AlertTriangle,
          advice: 'Avoid peak traffic hours. Asthmatics should keep inhalers close.',
        };
      case 'Poor':
        return {
          bg: 'bg-orange-500',
          text: 'text-orange-950',
          border: 'border-orange-600',
          badge: 'bg-orange-100 text-orange-800',
          icon: AlertTriangle,
          advice: 'Wear a cloth or surgical mask. Shift intense cardio workouts indoors.',
        };
      case 'Very Poor':
        return {
          bg: 'bg-red-500',
          text: 'text-white',
          border: 'border-red-600',
          badge: 'bg-red-100 text-red-800',
          icon: ShieldAlert,
          advice: 'Fitted N95 mask required outdoors. Keep home windows sealed.',
        };
      case 'Severe':
      default:
        return {
          bg: 'bg-purple-900',
          text: 'text-white',
          border: 'border-purple-950',
          badge: 'bg-purple-950 text-purple-200 border border-purple-800',
          icon: ShieldAlert,
          advice: 'Severe Smog Emergency. Avoid all outdoor exertion. Keep purifiers running.',
        };
    }
  };

  const theme = getCategoryTheme();
  const IconComponent = theme.icon;

  return (
    <div className={`p-6 rounded-3xl ${theme.bg} ${theme.text} shadow-lg transition-all`}>
      <div className="flex justify-between items-start">
        <div>
          <span className="text-xs uppercase font-extrabold tracking-wider opacity-90">
            Indian CPCB National AQI
          </span>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-5xl font-black tracking-tight">{naqi}</span>
            <span className="text-lg font-bold">{category}</span>
          </div>
        </div>
        <div className="p-3 bg-white/20 rounded-2xl backdrop-blur-sm">
          <IconComponent className="h-8 w-8" />
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-black/10 flex items-center justify-between text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <Wind className="h-3.5 w-3.5" /> Dominant: {dominantPollutant}
        </span>
        {updatedAt && (
          <span className="opacity-80">
            Updated {new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>

      <p className="mt-3 text-xs leading-relaxed opacity-95">
        {theme.advice}
      </p>
    </div>
  );
};
export default AQIBadge;
