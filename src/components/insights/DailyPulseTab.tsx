import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ExternalLink,
  Flame,
  Plus,
  ReceiptText,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  Project,
  RecurringTransaction,
  Transaction,
  TransactionType,
} from '../../types';
import { formatDate, formatINR, getTodayString } from '../../utils/formatters';
import type { InspectorSelection, LedgerNavigationFilter } from './insightsTypes';

interface DailyPulseTabProps {
  allTransactions: Transaction[];
  projects: Project[];
  recurringTransactions: RecurringTransaction[];
  incomeCategories: string[];
  expenseCategories: string[];
  currentUserId?: string;
  onQuickSaveTransaction: (
    txData: Omit<Transaction, 'id' | 'createdAt'>,
    editingId?: string
  ) => Promise<void> | void;
  onOpenNewTransaction: () => void;
  onEditTransaction: (t: Transaction) => void;
  onNavigateToTransactions: (filter?: LedgerNavigationFilter) => void;
  onSelectInspector: (sel: InspectorSelection) => void;
}

/**
 * Tab 1 (Default) of Unified Home:
 * - Inline Fast-Entry Quick-Add Strip
 * - Today & This-Month Burn + Upcoming Recurring Bills
 * - Recent Activity Feed
 */
export const DailyPulseTab: React.FC<DailyPulseTabProps> = ({
  allTransactions,
  projects,
  recurringTransactions,
  incomeCategories,
  expenseCategories,
  currentUserId,
  onQuickSaveTransaction,
  onOpenNewTransaction,
  onEditTransaction,
  onNavigateToTransactions,
  onSelectInspector,
}) => {
  const todayStr = getTodayString();
  const currentMonthKey = todayStr.slice(0, 7);
  const todayDayOfMonth = parseInt(todayStr.slice(8, 10), 10) || 1;

  // Quick-Add Form State
  const [qaType, setQaType] = useState<TransactionType>('Expense');
  const [qaAmount, setQaAmount] = useState<string>('');
  const [qaCategory, setQaCategory] = useState<string>(
    () => expenseCategories[0] || 'Food'
  );
  const [qaProjectValue, setQaProjectValue] = useState<string>('');
  const [qaDescription, setQaDescription] = useState<string>('');
  const [qaSaving, setQaSaving] = useState<boolean>(false);
  const [qaSavedFlash, setQaSavedFlash] = useState<boolean>(false);

  const activeCategories = qaType === 'Expense' ? expenseCategories : incomeCategories;

  // Keep category valid when switching Expense/Income
  const effectiveCategory = activeCategories.includes(qaCategory)
    ? qaCategory
    : activeCategories[0] || '';

  // Active (non-completed) projects & sub-projects for Quick-Add dropdown
  const projectOptions = useMemo(() => {
    const activeParents = projects
      .filter((p) => !p.parentId && !p.completed)
      .sort((a, b) => a.name.localeCompare(b.name));
    const subsByParent = new Map<string, Project[]>();
    for (const p of projects) {
      if (p.parentId && !p.completed) {
        const list = subsByParent.get(p.parentId) || [];
        list.push(p);
        subsByParent.set(p.parentId, list);
      }
    }

    const opts: Array<{ value: string; label: string }> = [];
    for (const parent of activeParents) {
      opts.push({ value: parent.name, label: parent.name });
      const subs = (subsByParent.get(parent.id) || []).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      for (const sub of subs) {
        opts.push({
          value: `${parent.name}:::${sub.name}`,
          label: `↳ ${parent.name} / ${sub.name}`,
        });
      }
    }
    return opts;
  }, [projects]);

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(qaAmount);
    if (!numericAmount || numericAmount <= 0 || !effectiveCategory) return;

    let tag = '';
    let subTag: string | null = null;
    if (qaProjectValue.includes(':::')) {
      const [p, s] = qaProjectValue.split(':::');
      tag = p;
      subTag = s;
    } else {
      tag = qaProjectValue;
    }

    setQaSaving(true);
    try {
      await onQuickSaveTransaction({
        slNo: allTransactions.length + 1,
        date: todayStr,
        type: qaType,
        category: effectiveCategory,
        amount: numericAmount,
        tag,
        subTag,
        description: qaDescription.trim(),
        createdByUserId: currentUserId,
      });
      setQaAmount('');
      setQaDescription('');
      setQaSavedFlash(true);
      setTimeout(() => setQaSavedFlash(false), 1800);
    } finally {
      setQaSaving(false);
    }
  };

  // Today & This-Month Burn
  const burnSummary = useMemo(() => {
    let todayOut = 0;
    let todayIn = 0;
    let todayCount = 0;
    let monthOut = 0;
    let monthIn = 0;
    let monthCount = 0;

    for (const t of allTransactions) {
      if (!t.date) continue;
      if (t.date === todayStr) {
        todayCount++;
        if (t.type === 'Expense') todayOut += t.amount;
        else todayIn += t.amount;
      }
      if (t.date.startsWith(currentMonthKey)) {
        monthCount++;
        if (t.type === 'Expense') monthOut += t.amount;
        else monthIn += t.amount;
      }
    }

    return {
      todayOut,
      todayIn,
      todayCount,
      monthOut,
      monthIn,
      monthNet: monthIn - monthOut,
      monthCount,
    };
  }, [allTransactions, todayStr, currentMonthKey]);

  // Upcoming Recurring Bills (due on or after today's day-of-month, then wrap-around)
  const upcomingRecurring = useMemo(() => {
    return [...recurringTransactions]
      .filter((r) => r.type === 'Expense')
      .sort((a, b) => {
        const aDiff =
          a.dayOfMonth >= todayDayOfMonth
            ? a.dayOfMonth - todayDayOfMonth
            : a.dayOfMonth + 31 - todayDayOfMonth;
        const bDiff =
          b.dayOfMonth >= todayDayOfMonth
            ? b.dayOfMonth - todayDayOfMonth
            : b.dayOfMonth + 31 - todayDayOfMonth;
        return aDiff - bDiff;
      })
      .slice(0, 4);
  }, [recurringTransactions, todayDayOfMonth]);

  // Recent 8 transactions
  const recentTransactions = useMemo(() => {
    return [...allTransactions]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
      .slice(0, 8);
  }, [allTransactions]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Inline Fast-Entry Quick-Add Strip */}
      <form
        onSubmit={handleQuickSave}
        className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Quick-Add Entry</h2>
              <p className="text-[11px] text-slate-500">
                Log today&apos;s expense or income in one step
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Expense / Income Toggle */}
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              {(['Expense', 'Income'] as const).map((typeOption) => (
                <button
                  key={typeOption}
                  type="button"
                  onClick={() => setQaType(typeOption)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    qaType === typeOption
                      ? typeOption === 'Expense'
                        ? 'bg-rose-600 text-white'
                        : 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {typeOption}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenNewTransaction}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              title="Open full transaction modal for attachments, notes, or custom date"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>More</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            placeholder="Amount (₹)"
            value={qaAmount}
            onChange={(e) => setQaAmount(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />

          <select
            value={effectiveCategory}
            onChange={(e) => setQaCategory(e.target.value)}
            aria-label="Category"
            className="sm:col-span-3 px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-hidden"
          >
            {activeCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={qaProjectValue}
            onChange={(e) => setQaProjectValue(e.target.value)}
            aria-label="Project"
            className="sm:col-span-3 px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-hidden"
          >
            <option value="">(No Project)</option>
            {projectOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Note / description (optional)"
            value={qaDescription}
            onChange={(e) => setQaDescription(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-hidden"
          />

          <button
            type="submit"
            disabled={qaSaving || !qaAmount || parseFloat(qaAmount) <= 0}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {qaSavedFlash ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Saved</span>
              </>
            ) : (
              <span>{qaSaving ? 'Saving...' : 'Save'}</span>
            )}
          </button>
        </div>
      </form>

      {/* Today & This-Month Burn + Upcoming Recurring */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {/* Daily & Monthly Burn */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Today & Month Burn
              </h2>
              <p className="text-[11px] text-slate-500">
                Live pulse for {formatDate(todayStr)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Today Spend
              </span>
              <span className="text-base sm:text-lg font-bold text-rose-700 tabular-nums block mt-0.5">
                {formatINR(burnSummary.todayOut)}
              </span>
              <span className="text-[10px] text-slate-500">
                {burnSummary.todayCount} entries · +{formatINR(burnSummary.todayIn)} in
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                onSelectInspector({
                  kind: 'month',
                  monthKey: currentMonthKey,
                  label: 'This Month',
                })
              }
              className="text-left p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-100 transition-colors cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                This Month Spend
              </span>
              <span className="text-base sm:text-lg font-bold text-slate-900 tabular-nums block mt-0.5">
                {formatINR(burnSummary.monthOut)}
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  burnSummary.monthNet >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                Net {formatINR(burnSummary.monthNet)} ({burnSummary.monthCount})
              </span>
            </button>
          </div>
        </div>

        {/* Upcoming Recurring Bills */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600" />
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Upcoming Recurring
                </h2>
                <p className="text-[11px] text-slate-500">
                  Scheduled monthly outflows
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              {recurringTransactions.filter((r) => r.type === 'Expense').length} active
            </span>
          </div>

          {upcomingRecurring.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No recurring expense rules configured.
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingRecurring.map((rule) => (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() =>
                    onSelectInspector({
                      kind: 'category',
                      type: rule.type,
                      category: rule.category,
                    })
                  }
                  className="w-full flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 hover:bg-indigo-50/60 border border-slate-100 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold shrink-0">
                      Day {rule.dayOfMonth}
                    </span>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-800 truncate block">
                        {rule.description || rule.category}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate block">
                        {rule.category}
                        {rule.tag ? ` · ${rule.tag}` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-rose-700 tabular-nums shrink-0">
                    {formatINR(rule.amount)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity Feed */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Recent Transactions
              </h2>
              <p className="text-[11px] text-slate-500">
                Latest 8 ledger entries — click any row to edit
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToTransactions()}
            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
          >
            <span>Open Ledger</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No transactions recorded yet. Use Quick-Add above to log your first entry.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentTransactions.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onEditTransaction(t)}
                className="w-full py-2.5 px-2 -mx-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer group"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {t.tag || '(No Project)'}
                    </span>
                    {t.subTag && (
                      <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded-md truncate max-w-[120px]">
                        {t.subTag}
                      </span>
                    )}
                    <span className="text-[10px] font-medium text-slate-400 shrink-0">
                      · {t.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {t.description || formatDate(t.date)}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`text-xs sm:text-sm font-bold tabular-nums block ${
                      t.type === 'Income' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {t.type === 'Income' ? '+' : '-'}
                    {formatINR(t.amount)}
                  </span>
                  <span className="text-[10px] text-slate-400 group-hover:text-slate-600 inline-flex items-center gap-0.5">
                    {formatDate(t.date)} <ArrowUpRight className="w-2.5 h-2.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
