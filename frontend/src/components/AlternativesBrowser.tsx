import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, ShoppingBag, AlertCircle } from 'lucide-react';
import api from '../services/api';

interface AlternativeItem {
  id: string;
  name: string;
  category: string;
  budget_tier: 'budget' | 'mid' | 'premium';
  cost_inr_min: number;
  cost_inr_max: number;
  impact_summary: string;
  caveat: string;
}

const BUDGET_TIERS = [
  { id: '', label: 'All Budgets' },
  { id: 'budget', label: 'Budget (₹0–₹3k)' },
  { id: 'mid', label: 'Mid-Range' },
  { id: 'premium', label: 'Premium' },
];

const CATEGORIES = [
  { id: '', label: 'All Categories' },
  { id: 'masks', label: 'N95 / FFP2 Masks' },
  { id: 'purifiers_diy', label: 'Purifiers & DIY' },
  { id: 'commute', label: 'Commute Swaps' },
  { id: 'kitchen_indoor', label: 'Kitchen & Smoke' },
  { id: 'cleaning', label: 'Dust & Sealing' },
  { id: 'health', label: 'Health Care' },
];

export const AlternativesBrowser: React.FC = () => {
  const [budgetTier, setBudgetTier] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [queryText, setQueryText] = useState<string>('');

  const { data: items = [], isLoading, isError } = useQuery<AlternativeItem[]>({
    queryKey: ['alternatives', budgetTier, category, queryText],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (budgetTier) params.set('budget_tier', budgetTier);
      if (category) params.set('category', category);
      if (queryText.trim()) params.set('q', queryText.trim());
      const res = await api.get(`/alternatives?${params.toString()}`);
      return res.data;
    },
    staleTime: 1000 * 60 * 10,
  });

  const formatCost = (min: number, max: number) => {
    if (min === 0 && max === 0) return '₹0 · Free Habit';
    if (min === max) return `₹${min.toLocaleString('en-IN')}`;
    return `₹${min.toLocaleString('en-IN')} – ₹${max.toLocaleString('en-IN')}`;
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#12151E] p-6 space-y-5 shadow-sm dark:shadow-none">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
            <ShoppingBag className="h-3.5 w-3.5" /> Grounded Indian Catalog
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white mt-0.5">
            Clean-Air &amp; Low-Emission Alternatives
          </h2>
        </div>

        {/* Search input */}
        <div className="relative w-full md:w-64">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search alternatives"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search N95, tadka, metro..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D13] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {BUDGET_TIERS.map((tier) => (
            <button
              key={tier.id || 'all'}
              type="button"
              aria-pressed={budgetTier === tier.id}
              onClick={() => setBudgetTier(tier.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                budgetTier === tier.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-500 dark:border-teal-500'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-[#0B0D13] dark:text-slate-300 dark:border-white/10 dark:hover:border-white/25'
              }`}
            >
              {tier.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0D13] text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-500"
        >
          {CATEGORIES.map((c) => (
            <option key={c.id || 'all'} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Catalog Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 rounded-xl bg-slate-100 dark:bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-300 text-xs">
          Unable to load alternatives catalog. Start the backend server to browse items.
        </div>
      ) : items.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No alternatives match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 dark:bg-[#0B0D13] dark:border-white/[0.08] flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-700 dark:bg-teal-500/10 dark:border-teal-400/30 dark:text-teal-300">
                    {item.budget_tier}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                    {formatCost(item.cost_inr_min, item.cost_inr_max)}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-snug">
                  {item.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.impact_summary}
                </p>
              </div>

              <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.06] flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300/90 leading-snug">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{item.caveat}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

export default AlternativesBrowser;
