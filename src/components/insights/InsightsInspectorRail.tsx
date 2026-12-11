import React, { useMemo } from 'react';
import {
  Award,
  ArrowUpRight,
  ExternalLink,
  Filter,
  ReceiptText,
  X,
} from 'lucide-react';
import type { Transaction } from '../../types';
import { formatDate, formatINR } from '../../utils/formatters';
import {
  filterTransactionsBySelection,
  type InspectorSelection,
  type LedgerNavigationFilter,
} from './insightsTypes';

interface InsightsInspectorRailProps {
  selection: InspectorSelection;
  onClearSelection: () => void;
  periodTransactions: Transaction[];
  knownProjectNames: Set<string>;
  dateFrom: string;
  dateTo: string;
  onEditTransaction: (t: Transaction) => void;
  onNavigateToTransactions: (filter?: LedgerNavigationFilter) => void;
}

/**
 * Persistent right-hand rail (desktop) / inline panel (mobile) showing
 * matching transactions for the clicked chart/card element with 1-click
 * Ledger drill-through and transaction editing.
 */
export const InsightsInspectorRail: React.FC<InsightsInspectorRailProps> = ({
  selection,
  onClearSelection,
  periodTransactions,
  knownProjectNames,
  dateFrom,
  dateTo,
  onEditTransaction,
  onNavigateToTransactions,
}) => {
  const matchedTransactions = useMemo(() => {
    if (!selection) {
      return [...periodTransactions]
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 6);
    }
    return filterTransactionsBySelection(
      periodTransactions,
      selection,
      knownProjectNames
    ).sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
  }, [selection, periodTransactions, knownProjectNames]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of matchedTransactions) {
      if (t.type === 'Income') income += t.amount;
      else expense += t.amount;
    }
    return {
      income,
      expense,
      net: income - expense,
      count: matchedTransactions.length,
    };
  }, [matchedTransactions]);

  const selectionTitle = useMemo(() => {
    if (!selection) return 'Highest-Value Entries';
    switch (selection.kind) {
      case 'month':
        return selection.label;
      case 'category':
        return `${selection.type}: ${selection.category}`;
      case 'division':
        return `Division: ${selection.division}`;
      case 'project':
        return selection.label;
      case 'no_project':
        return selection.label;
      case 'spender':
        return `Spender: ${selection.name}`;
    }
  }, [selection]);

  const handleOpenInLedger = () => {
    if (!selection) {
      onNavigateToTransactions({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        allDates: !dateFrom && !dateTo,
      });
      return;
    }

    const baseDates: LedgerNavigationFilter =
      selection.kind === 'month'
        ? { monthKey: selection.monthKey }
        : {
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
            allDates: !dateFrom && !dateTo,
          };

    switch (selection.kind) {
      case 'month':
        onNavigateToTransactions(baseDates);
        break;
      case 'category':
        onNavigateToTransactions({
          ...baseDates,
          type: selection.type,
          category: selection.category,
        });
        break;
      case 'project':
        onNavigateToTransactions({
          ...baseDates,
          tag: selection.tag,
          subTag: selection.subTag || undefined,
        });
        break;
      case 'no_project':
        onNavigateToTransactions({
          ...baseDates,
          noProject: true,
        });
        break;
      case 'spender':
        onNavigateToTransactions({
          ...baseDates,
          createdByUserId: selection.userId,
        });
        break;
      case 'division':
        onNavigateToTransactions({
          ...baseDates,
          tag: selection.projectNames.length === 1 ? selection.projectNames[0] : undefined,
        });
        break;
    }
  };

  return (
    <aside className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)] overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-slate-100 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {selection ? (
              <>
                <Filter className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Inline Inspector</span>
              </>
            ) : (
              <>
                <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Period Highlights</span>
              </>
            )}
          </div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate mt-0.5">
            {selectionTitle}
          </h2>
        </div>

        {selection && (
          <button
            type="button"
            onClick={onClearSelection}
            title="Clear selection"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Selection Mini Summary */}
      {selection && (
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 grid grid-cols-3 gap-2 text-center">
          <div>
            <span className="text-[10px] font-semibold text-slate-500 block">Inflow</span>
            <span className="text-xs font-bold text-emerald-700 tabular-nums">
              {formatINR(summary.income)}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-semibold text-slate-500 block">Outflow</span>
            <span className="text-xs font-bold text-rose-700 tabular-nums">
              {formatINR(summary.expense)}
            </span>
          </div>
          <div>
            <span className="text-[10px] font-semibold text-slate-500 block">
              Net ({summary.count})
            </span>
            <span
              className={`text-xs font-bold tabular-nums ${
                summary.net >= 0 ? 'text-slate-900' : 'text-rose-700'
              }`}
            >
              {formatINR(summary.net)}
            </span>
          </div>
        </div>
      )}

      {/* Transaction List */}
      <div className="p-3 sm:p-4 space-y-2 overflow-y-auto flex-1 min-h-[220px] max-h-[420px] lg:max-h-none">
        {!selection && (
          <p className="text-[11px] text-slate-500 mb-2">
            Click any bar, category slice, division, project, or team member to inspect matching entries here.
          </p>
        )}

        {matchedTransactions.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <ReceiptText className="w-6 h-6 text-slate-300" />
            <span>No transactions match this selection in the active period.</span>
          </div>
        ) : (
          matchedTransactions.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onEditTransaction(t)}
              className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-100 transition-colors group"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {t.tag || '(No Project)'}
                  </span>
                  {t.subTag && (
                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded-md truncate max-w-[100px]">
                      {t.subTag}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 truncate mt-0.5">
                  {t.description || t.category}
                </p>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {formatDate(t.date)} · {t.category}
                </span>
              </div>

              <div className="text-right shrink-0">
                <span
                  className={`text-xs font-bold tabular-nums block ${
                    t.type === 'Income' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {t.type === 'Income' ? '+' : '-'}
                  {formatINR(t.amount)}
                </span>
                <span className="text-[10px] text-slate-400 group-hover:text-slate-600 inline-flex items-center gap-0.5">
                  Edit <ArrowUpRight className="w-2.5 h-2.5" />
                </span>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer CTA */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/70">
        <button
          type="button"
          onClick={handleOpenInLedger}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>{selection ? 'Open Selection in Ledger' : 'Open Full Ledger'}</span>
        </button>
      </div>
    </aside>
  );
};
