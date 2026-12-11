import React, { useMemo } from 'react';
import {
  PieChart as PieIcon,
  Repeat,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RecurringTransaction, Transaction, TransactionType } from '../../types';
import { formatINR } from '../../utils/formatters';
import { INSIGHTS_PALETTE, type InspectorSelection } from './insightsTypes';

interface CashflowCategoriesTabProps {
  transactions: Transaction[];
  recurringTransactions: RecurringTransaction[];
  selection: InspectorSelection;
  onSelect: (sel: InspectorSelection) => void;
}

interface CategoryDatum {
  name: string;
  value: number;
  pct: number;
  count: number;
}

function buildCategoryBreakdown(
  transactions: Transaction[],
  type: TransactionType
): CategoryDatum[] {
  const map = new Map<string, { value: number; count: number }>();
  let total = 0;

  for (const t of transactions) {
    if (t.type !== type) continue;
    const prev = map.get(t.category) || { value: 0, count: 0 };
    prev.value += t.amount;
    prev.count += 1;
    map.set(t.category, prev);
    total += t.amount;
  }

  return Array.from(map.entries())
    .map(([name, entry]) => ({
      name,
      value: entry.value,
      count: entry.count,
      pct: total > 0 ? Math.round((entry.value / total) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

interface CategoryDistributionCardProps {
  title: string;
  type: TransactionType;
  data: CategoryDatum[];
  emptyMessage: string;
  icon: React.ReactNode;
  selection: InspectorSelection;
  onSelect: (sel: InspectorSelection) => void;
}

const CategoryDistributionCard: React.FC<CategoryDistributionCardProps> = ({
  title,
  type,
  data,
  emptyMessage,
  icon,
  selection,
  onSelect,
}) => {
  const activeCategory =
    selection?.kind === 'category' && selection.type === type
      ? selection.category
      : null;

  const handleToggle = (categoryName: string) => {
    if (activeCategory === categoryName) {
      onSelect(null);
    } else {
      onSelect({ kind: 'category', type, category: categoryName });
    }
  };

  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            {icon}
            <h2 className="text-sm sm:text-base font-bold text-slate-900">{title}</h2>
          </div>
          <span className="text-[11px] font-medium text-slate-400">
            Click slice to inspect
          </span>
        </div>

        <div className="h-52 sm:h-56 w-full">
          {data.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              {emptyMessage}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={72}
                  paddingAngle={3}
                  dataKey="value"
                  onClick={(entry) => {
                    if (entry?.name) handleToggle(String(entry.name));
                  }}
                  className="cursor-pointer outline-hidden"
                >
                  {data.map((entry, i) => {
                    const isSelected = activeCategory === entry.name;
                    const isDimmed = activeCategory !== null && !isSelected;
                    return (
                      <Cell
                        key={`${type}-${entry.name}`}
                        fill={INSIGHTS_PALETTE[i % INSIGHTS_PALETTE.length]}
                        opacity={isDimmed ? 0.35 : 1}
                        stroke={isSelected ? '#0f172a' : 'none'}
                        strokeWidth={isSelected ? 2 : 0}
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  formatter={(val: unknown) => [
                    formatINR(Number(val) || 0),
                    type === 'Expense' ? 'Spent' : 'Earned',
                  ]}
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    borderRadius: '0.75rem',
                    border: 'none',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="space-y-1.5 mt-2 pt-2 border-t border-slate-100 max-h-52 overflow-y-auto no-scrollbar">
          {data.map((item, idx) => {
            const isSelected = activeCategory === item.name;
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => handleToggle(item.name)}
                className={`w-full text-left p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-amber-50 ring-1 ring-amber-300'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex justify-between items-center text-xs mb-1 gap-2">
                  <span className="font-semibold text-slate-700 truncate">
                    {item.name}{' '}
                    <span className="text-[10px] text-slate-400 font-normal">
                      ({item.count})
                    </span>
                  </span>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${
                      type === 'Income' ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {formatINR(item.value)} ({item.pct}%)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${item.pct}%`,
                      backgroundColor: INSIGHTS_PALETTE[idx % INSIGHTS_PALETTE.length],
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * Tab 1: Monthly Cashflow & Net Trajectory, Recurring vs. Variable Spend,
 * and interactive Expense & Income Category drill-downs.
 */
export const CashflowCategoriesTab: React.FC<CashflowCategoriesTabProps> = ({
  transactions,
  recurringTransactions,
  selection,
  onSelect,
}) => {
  // Monthly Cashflow data
  const monthlyData = useMemo(() => {
    const map = new Map<
      string,
      { monthKey: string; month: string; Income: number; Expense: number; Net: number }
    >();
    const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

    for (const t of sorted) {
      if (!t.date || t.date.length < 7) continue;
      const monthKey = t.date.substring(0, 7);
      if (!map.has(monthKey)) {
        const [y, m] = monthKey.split('-');
        const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
        map.set(monthKey, {
          monthKey,
          month: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
          Income: 0,
          Expense: 0,
          Net: 0,
        });
      }
      const entry = map.get(monthKey)!;
      if (t.type === 'Income') entry.Income += t.amount;
      else entry.Expense += t.amount;
      entry.Net = entry.Income - entry.Expense;
    }

    return Array.from(map.values());
  }, [transactions]);

  const expenseCatData = useMemo(
    () => buildCategoryBreakdown(transactions, 'Expense'),
    [transactions]
  );
  const incomeCatData = useMemo(
    () => buildCategoryBreakdown(transactions, 'Income'),
    [transactions]
  );

  // Recurring vs. Variable Spend analysis
  const recurringAnalysis = useMemo(() => {
    const expenseRules = recurringTransactions.filter((r) => r.type === 'Expense');
    const incomeRules = recurringTransactions.filter((r) => r.type === 'Income');
    const monthlyFixedOutflow = expenseRules.reduce((s, r) => s + r.amount, 0);
    const monthlyFixedInflow = incomeRules.reduce((s, r) => s + r.amount, 0);

    // Match period expenses against recurring rule signatures
    const ruleSignatures = new Set(
      expenseRules.map(
        (r) => `${r.category}:::${r.tag || ''}:::${(r.description || '').trim().toLowerCase()}`
      )
    );

    let recurringActual = 0;
    let variableActual = 0;
    for (const t of transactions) {
      if (t.type !== 'Expense') continue;
      const sig = `${t.category}:::${t.tag || ''}:::${(t.description || '').trim().toLowerCase()}`;
      if (ruleSignatures.has(sig)) recurringActual += t.amount;
      else variableActual += t.amount;
    }

    const totalActual = recurringActual + variableActual;
    const recurringPct = totalActual > 0 ? Math.round((recurringActual / totalActual) * 100) : 0;

    return {
      expenseRules,
      monthlyFixedOutflow,
      monthlyFixedInflow,
      recurringActual,
      variableActual,
      recurringPct,
      variablePct: totalActual > 0 ? 100 - recurringPct : 0,
    };
  }, [transactions, recurringTransactions]);

  const selectedMonthKey = selection?.kind === 'month' ? selection.monthKey : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Monthly Trajectory + Net Surplus Line */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Net Surplus & Monthly Trajectory
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500">
              Inflow vs. Outflow with Net Cashflow trendline — click any month to inspect
            </p>
          </div>
          {selectedMonthKey && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg hover:bg-amber-100 transition-colors"
            >
              Showing {selection?.kind === 'month' ? selection.label : ''} · Clear
            </button>
          )}
        </div>

        <div className="h-60 sm:h-72 w-full">
          {monthlyData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              No historical data for this period
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={monthlyData}
                margin={{ top: 10, right: 10, left: -12, bottom: 0 }}
                onClick={(state) => {
                  const payload = (state as { activePayload?: Array<{ payload?: { monthKey?: string; month?: string } }> })?.activePayload?.[0]?.payload;
                  if (payload?.monthKey && payload?.month) {
                    if (selectedMonthKey === payload.monthKey) {
                      onSelect(null);
                    } else {
                      onSelect({
                        kind: 'month',
                        monthKey: payload.monthKey,
                        label: payload.month,
                      });
                    }
                  }
                }}
                className="cursor-pointer"
              >
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={10}
                  tickLine={false}
                  width={42}
                  tickFormatter={(val) =>
                    Math.abs(val) >= 1000 ? `₹${Math.round(val / 1000)}k` : `₹${val}`
                  }
                />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [
                    formatINR(Number(val) || 0),
                    String(name ?? ''),
                  ]}
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    borderRadius: '0.75rem',
                    border: 'none',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                <Bar dataKey="Income" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={32}>
                  {monthlyData.map((entry) => (
                    <Cell
                      key={`inc-${entry.monthKey}`}
                      opacity={
                        selectedMonthKey && selectedMonthKey !== entry.monthKey ? 0.35 : 1
                      }
                    />
                  ))}
                </Bar>
                <Bar dataKey="Expense" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={32}>
                  {monthlyData.map((entry) => (
                    <Cell
                      key={`exp-${entry.monthKey}`}
                      opacity={
                        selectedMonthKey && selectedMonthKey !== entry.monthKey ? 0.35 : 1
                      }
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="Net"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#6366f1' }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Recurring vs. Variable Spend */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Repeat className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Recurring vs. Variable Spend
              </h2>
              <p className="text-[11px] text-slate-500">
                Scheduled monthly commitments ({recurringAnalysis.expenseRules.length} active expense rules) vs. ad-hoc outflow
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Monthly Fixed Baseline
            </span>
            <span className="text-sm font-bold text-indigo-700 tabular-nums">
              {formatINR(recurringAnalysis.monthlyFixedOutflow)}/mo
            </span>
          </div>
        </div>

        {/* Stacked Ratio Bar */}
        <div className="space-y-2">
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-indigo-500 transition-all"
              style={{ width: `${recurringAnalysis.recurringPct}%` }}
              title={`Recurring: ${formatINR(recurringAnalysis.recurringActual)}`}
            />
            <div
              className="h-full bg-rose-400 transition-all"
              style={{ width: `${recurringAnalysis.variablePct}%` }}
              title={`Variable: ${formatINR(recurringAnalysis.variableActual)}`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" />
              <span className="font-semibold text-slate-700">
                Recurring Matched: {formatINR(recurringAnalysis.recurringActual)} (
                {recurringAnalysis.recurringPct}%)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" />
              <span className="font-semibold text-slate-700">
                Variable / Ad-hoc: {formatINR(recurringAnalysis.variableActual)} (
                {recurringAnalysis.variablePct}%)
              </span>
            </div>
          </div>
        </div>

        {recurringAnalysis.expenseRules.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
            {recurringAnalysis.expenseRules.slice(0, 6).map((rule) => (
              <button
                key={rule.id}
                type="button"
                onClick={() =>
                  onSelect({
                    kind: 'category',
                    type: rule.type,
                    category: rule.category,
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-indigo-50 border border-slate-200 text-[11px] transition-colors cursor-pointer"
              >
                <span className="font-semibold text-slate-800 truncate max-w-[140px]">
                  {rule.description || rule.category}
                </span>
                <span className="font-bold text-indigo-700 tabular-nums">
                  {formatINR(rule.amount)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Expense & Income Category Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <CategoryDistributionCard
          title="Expense Category Distribution"
          type="Expense"
          data={expenseCatData}
          emptyMessage="No expenses recorded in this period"
          icon={<PieIcon className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600" />}
          selection={selection}
          onSelect={onSelect}
        />
        <CategoryDistributionCard
          title="Revenue & Inflow Streams"
          type="Income"
          data={incomeCatData}
          emptyMessage="No income entries recorded in this period"
          icon={<TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />}
          selection={selection}
          onSelect={onSelect}
        />
      </div>
    </div>
  );
};
