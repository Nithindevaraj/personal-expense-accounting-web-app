import type { Transaction, TransactionType } from '../../types';

export type InsightsTimePreset = '3m' | '6m' | '12m' | 'ytd' | 'all' | 'custom';

export type InsightsTab = 'cashflow' | 'projects';

export type InspectorSelection =
  | { kind: 'month'; monthKey: string; label: string }
  | { kind: 'category'; type: TransactionType; category: string }
  | { kind: 'division'; division: string; projectNames: string[] }
  | { kind: 'project'; tag: string; subTag?: string | null; label: string }
  | { kind: 'no_project'; label: string }
  | { kind: 'spender'; userId: string; name: string }
  | null;

export interface LedgerNavigationFilter {
  tag?: string;
  subTag?: string;
  noProject?: boolean;
  type?: TransactionType;
  category?: string;
  monthKey?: string;
  dateFrom?: string;
  dateTo?: string;
  allDates?: boolean;
  createdByUserId?: string;
}

export const INSIGHTS_PALETTE = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#6366f1',
  '#14b8a6',
  '#84cc16',
];

/**
 * Filter transactions matching the current InspectorSelection.
 */
export function filterTransactionsBySelection(
  transactions: Transaction[],
  selection: InspectorSelection,
  knownProjectNames: Set<string>
): Transaction[] {
  if (!selection) return [];

  switch (selection.kind) {
    case 'month':
      return transactions.filter((t) => t.date?.startsWith(selection.monthKey));
    case 'category':
      return transactions.filter(
        (t) => t.type === selection.type && t.category === selection.category
      );
    case 'division': {
      const allowed = new Set(selection.projectNames);
      return transactions.filter((t) => t.tag && allowed.has(t.tag));
    }
    case 'project':
      return transactions.filter((t) => {
        if (t.tag !== selection.tag) return false;
        if (selection.subTag) return t.subTag === selection.subTag;
        return true;
      });
    case 'no_project':
      return transactions.filter((t) => !t.tag || !knownProjectNames.has(t.tag));
    case 'spender':
      return transactions.filter((t) =>
        selection.userId === '__unassigned__'
          ? !t.createdByUserId
          : t.createdByUserId === selection.userId
      );
    default:
      return [];
  }
}
