import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  Layers,
  Repeat,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  Project,
  RecurringTransaction,
  TeamMember,
  Transaction,
} from '../types';
import { formatINR } from '../utils/formatters';
import { CashflowCategoriesTab } from './insights/CashflowCategoriesTab';
import { InsightsInspectorRail } from './insights/InsightsInspectorRail';
import { ProjectsDivisionsTeamTab } from './insights/ProjectsDivisionsTeamTab';
import type {
  InsightsTab,
  InsightsTimePreset,
  InspectorSelection,
  LedgerNavigationFilter,
} from './insights/insightsTypes';

interface AnalyticsViewProps {
  transactions: Transaction[];
  projects: Project[];
  divisions?: string[];
  teamMembers?: TeamMember[];
  recurringTransactions?: RecurringTransaction[];
  onNavigateToTransactions: (filter?: LedgerNavigationFilter) => void;
  onNavigateToProjects: () => void;
  onEditTransaction: (t: Transaction) => void;
}

const TIME_PRESETS: Array<{ id: InsightsTimePreset; label: string }> = [
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: '12m', label: '12M' },
  { id: 'ytd', label: 'YTD' },
  { id: 'all', label: 'All' },
  { id: 'custom', label: 'Custom' },
];

function computeDateBounds(
  preset: InsightsTimePreset,
  customFrom: string,
  customTo: string,
  now: Date
): { from: string; to: string } {
  const toIso = (d: Date) => d.toISOString().split('T')[0];

  if (preset === 'all') return { from: '', to: '' };
  if (preset === 'custom') return { from: customFrom, to: customTo };

  const end = toIso(now);
  if (preset === 'ytd') {
    return { from: `${now.getFullYear()}-01-01`, to: end };
  }

  const monthsBack = preset === '3m' ? 3 : preset === '6m' ? 6 : 12;
  const start = new Date(now.getFullYear(), now.getMonth() - monthsBack + 1, 1);
  return { from: toIso(start), to: end };
}

/**
 * Interactive Insights screen ("Visual Drill-down Explorer") with minimalist
 * time-range chips, executive KPIs, a 2-tab split, and a persistent Inspector rail.
 */
export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  transactions,
  projects,
  divisions = [],
  teamMembers = [],
  recurringTransactions = [],
  onNavigateToTransactions,
  onNavigateToProjects,
  onEditTransaction,
}) => {
  const [timePreset, setTimePreset] = useState<InsightsTimePreset>('6m');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [activeTab, setActiveTab] = useState<InsightsTab>('cashflow');
  const [selection, setSelection] = useState<InspectorSelection>(null);
  const [now] = useState(() => new Date());

  const { from: dateFrom, to: dateTo } = useMemo(
    () => computeDateBounds(timePreset, customFrom, customTo, now),
    [timePreset, customFrom, customTo, now]
  );

  const periodTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (!t.date) return false;
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      return true;
    });
  }, [transactions, dateFrom, dateTo]);

  const knownProjectNames = useMemo(() => {
    return new Set(projects.filter((p) => !p.parentId).map((p) => p.name));
  }, [projects]);

  const kpis = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of periodTransactions) {
      if (t.type === 'Income') income += t.amount;
      else expense += t.amount;
    }
    const net = income - expense;
    const marginPct = income > 0 ? Math.round((net / income) * 100) : 0;
    const monthlyRecurring = recurringTransactions
      .filter((r) => r.type === 'Expense')
      .reduce((sum, r) => sum + r.amount, 0);

    return {
      income,
      expense,
      net,
      marginPct,
      monthlyRecurring,
      count: periodTransactions.length,
    };
  }, [periodTransactions, recurringTransactions]);

  const handlePresetChange = (preset: InsightsTimePreset) => {
    setTimePreset(preset);
    setSelection(null);
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-12 animate-fade-in">
      {/* Header + Minimalist Time-Range Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-600 shrink-0" />
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Financial Insights Explorer
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Full-history drill-down across cashflow, categories, divisions, budgets, and team spend
          </p>
        </div>

        {/* Minimalist Chips + Custom Range */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            {TIME_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetChange(p.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  timePreset === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {timePreset === 'custom' && (
            <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-xl border border-slate-200">
              <CalendarRange className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="date"
                value={customFrom}
                onChange={(e) => {
                  setCustomFrom(e.target.value);
                  setSelection(null);
                }}
                aria-label="From date"
                className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-hidden"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => {
                  setCustomTo(e.target.value);
                  setSelection(null);
                }}
                aria-label="To date"
                className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-hidden"
              />
            </div>
          )}
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Net Cashflow</span>
            <Wallet className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <p
            className={`text-base sm:text-lg font-bold tabular-nums mt-1 ${
              kpis.net >= 0 ? 'text-slate-900' : 'text-rose-700'
            }`}
          >
            {formatINR(kpis.net)}
          </p>
          <span className="text-[10px] text-slate-400">{kpis.count} entries</span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Total Inflow</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <p className="text-base sm:text-lg font-bold text-emerald-700 tabular-nums mt-1">
            {formatINR(kpis.income)}
          </p>
          <span className="text-[10px] text-slate-400">Period revenue</span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Total Outflow</span>
            <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
          </div>
          <p className="text-base sm:text-lg font-bold text-rose-700 tabular-nums mt-1">
            {formatINR(kpis.expense)}
          </p>
          <span className="text-[10px] text-slate-400">Period spend</span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Net Margin</span>
            <BarChart3 className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <p
            className={`text-base sm:text-lg font-bold tabular-nums mt-1 ${
              kpis.marginPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {kpis.marginPct}%
          </p>
          <span className="text-[10px] text-slate-400">Savings rate</span>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Recurring Burn</span>
            <Repeat className="w-3.5 h-3.5 text-indigo-500" />
          </div>
          <p className="text-base sm:text-lg font-bold text-indigo-700 tabular-nums mt-1">
            {formatINR(kpis.monthlyRecurring)}
          </p>
          <span className="text-[10px] text-slate-400">Fixed monthly</span>
        </div>
      </div>

      {/* Focused 2-Tab Switcher */}
      <div className="inline-flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('cashflow')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'cashflow'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Cashflow & Categories</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('projects')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'projects'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Projects, Divisions & Team</span>
        </button>
      </div>

      {/* Main Content + Persistent Desktop Inspector Rail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="lg:col-span-8">
          {activeTab === 'cashflow' ? (
            <CashflowCategoriesTab
              transactions={periodTransactions}
              recurringTransactions={recurringTransactions}
              selection={selection}
              onSelect={setSelection}
            />
          ) : (
            <ProjectsDivisionsTeamTab
              transactions={periodTransactions}
              projects={projects}
              divisions={divisions}
              teamMembers={teamMembers}
              knownProjectNames={knownProjectNames}
              selection={selection}
              onSelect={setSelection}
              onNavigateToProjects={onNavigateToProjects}
            />
          )}
        </div>

        <div className="lg:col-span-4">
          <InsightsInspectorRail
            selection={selection}
            onClearSelection={() => setSelection(null)}
            periodTransactions={periodTransactions}
            knownProjectNames={knownProjectNames}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onEditTransaction={onEditTransaction}
            onNavigateToTransactions={onNavigateToTransactions}
          />
        </div>
      </div>
    </div>
  );
};
