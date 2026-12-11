import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarRange,
  ChevronDown,
  Layers,
  TrendingUp,
} from 'lucide-react';
import {
  AnimatedGrowthSparkIcon,
  AnimatedMarginBarsIcon,
  AnimatedOutflowSparkIcon,
  AnimatedRibbonRepeatIcon,
  AnimatedWalletCoinsIcon,
} from './insights/AnimatedKpiIcons';
import type {
  Project,
  RecurringTransaction,
  TeamMember,
  Transaction,
} from '../types';
import { formatINR } from '../utils/formatters';
import { CashflowCategoriesTab } from './insights/CashflowCategoriesTab';
import { DailyPulseTab } from './insights/DailyPulseTab';
import { InsightsInspectorRail } from './insights/InsightsInspectorRail';
import { ProjectsDivisionsTeamTab } from './insights/ProjectsDivisionsTeamTab';
import type {
  InspectorSelection,
  LedgerNavigationFilter,
} from './insights/insightsTypes';

interface DashboardViewProps {
  transactions: Transaction[];
  projects: Project[];
  divisions?: string[];
  teamMembers?: TeamMember[];
  recurringTransactions?: RecurringTransaction[];
  incomeCategories?: string[];
  expenseCategories?: string[];
  currentUserId?: string;
  onQuickSaveTransaction: (
    txData: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string
  ) => Promise<void> | void;
  onOpenNewTransaction: () => void;
  onNavigateToTransactions: (filter?: LedgerNavigationFilter) => void;
  onNavigateToProjects: () => void;
  onEditTransaction: (t: Transaction) => void;
}

type HomeTab = 'pulse' | 'cashflow' | 'projects';
type UnifiedTimeRange =
  | 'last_30_days'
  | 'period'
  | '3m'
  | '6m'
  | 'ytd'
  | 'all'
  | 'custom';

const MONTHS = [
  { value: 1, short: 'Jan', label: 'January' },
  { value: 2, short: 'Feb', label: 'February' },
  { value: 3, short: 'Mar', label: 'March' },
  { value: 4, short: 'Apr', label: 'April' },
  { value: 5, short: 'May', label: 'May' },
  { value: 6, short: 'Jun', label: 'June' },
  { value: 7, short: 'Jul', label: 'July' },
  { value: 8, short: 'Aug', label: 'August' },
  { value: 9, short: 'Sep', label: 'September' },
  { value: 10, short: 'Oct', label: 'October' },
  { value: 11, short: 'Nov', label: 'November' },
  { value: 12, short: 'Dec', label: 'December' },
] as const;

function computeDateBounds(
  timeRange: UnifiedTimeRange,
  selectedMonth: number | null,
  selectedYear: number | null,
  customFrom: string,
  customTo: string,
  now: Date
): { from: string; to: string } {
  const toIso = (d: Date) => d.toISOString().split('T')[0];

  if (timeRange === 'all') return { from: '', to: '' };
  if (timeRange === 'custom') return { from: customFrom, to: customTo };

  const end = toIso(now);
  if (timeRange === 'last_30_days') {
    const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { from: toIso(cutoff), to: end };
  }

  if (timeRange === 'ytd') {
    return { from: `${now.getFullYear()}-01-01`, to: end };
  }

  if (timeRange === '3m' || timeRange === '6m') {
    const monthsBack = timeRange === '3m' ? 3 : 6;
    const start = new Date(now.getFullYear(), now.getMonth() - monthsBack + 1, 1);
    return { from: toIso(start), to: end };
  }

  // 'period': Month and/or Year
  const year = selectedYear ?? now.getFullYear();
  if (selectedMonth !== null) {
    const mStr = String(selectedMonth).padStart(2, '0');
    const lastDay = new Date(year, selectedMonth, 0).getDate();
    return {
      from: `${year}-${mStr}-01`,
      to: `${year}-${mStr}-${String(lastDay).padStart(2, '0')}`,
    };
  }
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/**
 * Unified Home Screen combining:
 * - Unified Filter Strip (L.30Days, Month, Year, 3M, 6M, YTD, All, Custom)
 * - Executive KPI Strip
 * - 3-Tab Switcher (Daily Pulse | Cashflow & Categories | Projects, Divisions & Team)
 * - Persistent Inline Inspector Rail
 */
export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  projects,
  divisions = [],
  teamMembers = [],
  recurringTransactions = [],
  incomeCategories = [],
  expenseCategories = [],
  currentUserId,
  onQuickSaveTransaction,
  onOpenNewTransaction,
  onNavigateToTransactions,
  onNavigateToProjects,
  onEditTransaction,
}) => {
  const [activeTab, setActiveTab] = useState<HomeTab>('pulse');
  const [timeRange, setTimeRange] = useState<UnifiedTimeRange>('last_30_days');
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [openDropdown, setOpenDropdown] = useState<'month' | 'year' | null>(null);
  const [selection, setSelection] = useState<InspectorSelection>(null);
  const [currentDate] = useState(() => new Date());
  const dropdownContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(e.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openDropdown]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentDate.getFullYear()]);
    for (const t of transactions) {
      if (t.date && t.date.length >= 4) {
        const y = parseInt(t.date.slice(0, 4), 10);
        if (!Number.isNaN(y)) years.add(y);
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [transactions, currentDate]);

  const { from: dateFrom, to: dateTo } = useMemo(
    () =>
      computeDateBounds(
        timeRange,
        selectedMonth,
        selectedYear,
        customFrom,
        customTo,
        currentDate
      ),
    [timeRange, selectedMonth, selectedYear, customFrom, customTo, currentDate]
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

  const selectPresetRange = (range: UnifiedTimeRange) => {
    setTimeRange(range);
    if (range !== 'period') {
      setSelectedMonth(null);
      setSelectedYear(null);
    }
    setOpenDropdown(null);
    setSelection(null);
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-12 animate-fade-in">
      {/* Unified Filter Strip */}
      <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3 bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs">

        {/* Unified Filter Strip */}
        <div
          ref={dropdownContainerRef}
          className="relative flex flex-wrap items-center gap-2 w-full xl:w-auto"
        >
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto no-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => selectPresetRange('last_30_days')}
              className={`px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                timeRange === 'last_30_days'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              L.30Days
            </button>

            {/* Month Dropdown Trigger */}
            <button
              type="button"
              onClick={() =>
                setOpenDropdown((prev) => (prev === 'month' ? null : 'month'))
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                timeRange === 'period' && selectedMonth !== null
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>
                {timeRange === 'period' && selectedMonth !== null
                  ? MONTHS.find((m) => m.value === selectedMonth)?.short || 'Month'
                  : 'Month'}
              </span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {/* Year Dropdown Trigger */}
            <button
              type="button"
              onClick={() =>
                setOpenDropdown((prev) => (prev === 'year' ? null : 'year'))
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                timeRange === 'period' && selectedYear !== null
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>
                {timeRange === 'period' && selectedYear !== null
                  ? selectedYear
                  : 'Year'}
              </span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {(
              [
                { id: '3m', label: '3M' },
                { id: '6m', label: '6M' },
                { id: 'ytd', label: 'YTD' },
                { id: 'all', label: 'All' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPresetRange(preset.id)}
                className={`px-2.5 py-1 text-[11px] sm:text-xs font-bold rounded-lg transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                  timeRange === preset.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Month Dropdown Menu */}
          {openDropdown === 'month' && (
            <div className="absolute left-0 top-full mt-1.5 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-2 grid grid-cols-3 gap-1 w-60">
              {MONTHS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => {
                    setTimeRange('period');
                    setSelectedMonth(m.value);
                    if (selectedYear === null) {
                      setSelectedYear(currentDate.getFullYear());
                    }
                    setOpenDropdown(null);
                    setSelection(null);
                  }}
                  className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    timeRange === 'period' && selectedMonth === m.value
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {m.short}
                </button>
              ))}
            </div>
          )}

          {/* Year Dropdown Menu */}
          {openDropdown === 'year' && (
            <div className="absolute left-16 top-full mt-1.5 z-30 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 w-32 space-y-0.5">
              {availableYears.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => {
                    setTimeRange('period');
                    setSelectedYear(y);
                    setOpenDropdown(null);
                    setSelection(null);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    timeRange === 'period' && selectedYear === y
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          )}

          {/* Custom Date Inputs */}
          {timeRange === 'custom' && (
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
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 block truncate">Net Cashflow</span>
            <p
              className={`text-sm sm:text-base lg:text-lg font-bold tabular-nums mt-0.5 truncate ${
                kpis.net >= 0 ? 'text-slate-900' : 'text-rose-700'
              }`}
            >
              {formatINR(kpis.net)}
            </p>
            <span className="text-[10px] text-slate-400">{kpis.count} entries</span>
          </div>
          <AnimatedWalletCoinsIcon className="w-7 h-7 sm:w-8 sm:h-8 text-indigo-500 shrink-0" />
        </div>

        <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 block truncate">Total Inflow</span>
            <p className="text-sm sm:text-base lg:text-lg font-bold text-emerald-700 tabular-nums mt-0.5 truncate">
              {formatINR(kpis.income)}
            </p>
            <span className="text-[10px] text-slate-400">Period revenue</span>
          </div>
          <AnimatedGrowthSparkIcon className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-500 shrink-0" />
        </div>

        <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 block truncate">Total Outflow</span>
            <p className="text-sm sm:text-base lg:text-lg font-bold text-rose-700 tabular-nums mt-0.5 truncate">
              {formatINR(kpis.expense)}
            </p>
            <span className="text-[10px] text-slate-400">Period spend</span>
          </div>
          <AnimatedOutflowSparkIcon className="w-7 h-7 sm:w-8 sm:h-8 text-rose-500 shrink-0" />
        </div>

        <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 block truncate">Net Margin</span>
            <p
              className={`text-sm sm:text-base lg:text-lg font-bold tabular-nums mt-0.5 truncate ${
                kpis.marginPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {kpis.marginPct}%
            </p>
            <span className="text-[10px] text-slate-400">Savings rate</span>
          </div>
          <AnimatedMarginBarsIcon className="w-7 h-7 sm:w-8 sm:h-8 text-amber-500 shrink-0" />
        </div>

        <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 shadow-xs col-span-2 sm:col-span-1 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-slate-500 block truncate">Recurring Burn</span>
            <p className="text-sm sm:text-base lg:text-lg font-bold text-indigo-700 tabular-nums mt-0.5 truncate">
              {formatINR(kpis.monthlyRecurring)}
            </p>
            <span className="text-[10px] text-slate-400">Fixed monthly</span>
          </div>
          <AnimatedRibbonRepeatIcon className="w-7 h-7 sm:w-8 sm:h-8 text-indigo-500 shrink-0" />
        </div>
      </div>

      {/* Unified 3-Tab Switcher */}
      <div className="inline-flex flex-wrap items-center bg-white p-1 rounded-xl border border-slate-200 shadow-xs gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('pulse')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'pulse'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Daily Pulse</span>
        </button>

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
          {activeTab === 'pulse' && (
            <DailyPulseTab
              allTransactions={transactions}
              projects={projects}
              recurringTransactions={recurringTransactions}
              incomeCategories={incomeCategories}
              expenseCategories={expenseCategories}
              currentUserId={currentUserId}
              onQuickSaveTransaction={onQuickSaveTransaction}
              onOpenNewTransaction={onOpenNewTransaction}
              onEditTransaction={onEditTransaction}
              onNavigateToTransactions={onNavigateToTransactions}
              onSelectInspector={setSelection}
            />
          )}

          {activeTab === 'cashflow' && (
            <CashflowCategoriesTab
              transactions={periodTransactions}
              recurringTransactions={recurringTransactions}
              selection={selection}
              onSelect={setSelection}
            />
          )}

          {activeTab === 'projects' && (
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
