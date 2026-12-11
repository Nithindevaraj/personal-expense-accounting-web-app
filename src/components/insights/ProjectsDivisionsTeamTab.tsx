import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Gauge,
  Layers,
  Users,
} from 'lucide-react';
import type { Project, TeamMember, Transaction } from '../../types';
import { formatINR } from '../../utils/formatters';
import type { InspectorSelection } from './insightsTypes';

interface ProjectsDivisionsTeamTabProps {
  transactions: Transaction[];
  projects: Project[];
  divisions: string[];
  teamMembers: TeamMember[];
  knownProjectNames: Set<string>;
  selection: InspectorSelection;
  onSelect: (sel: InspectorSelection) => void;
  onNavigateToProjects: () => void;
}

interface SubProjectStats {
  project: Project;
  income: number;
  expense: number;
  net: number;
  count: number;
}

interface ProjectStats {
  project: Project;
  income: number;
  expense: number;
  net: number;
  count: number;
  subProjects: SubProjectStats[];
}

interface DivisionGroup {
  division: string;
  projects: ProjectStats[];
  income: number;
  expense: number;
  net: number;
  count: number;
}

/**
 * Tab 2: Division -> Project -> Sub-project + (No Project) drillable hierarchy,
 * Budget vs. Actual Health bars, and Team / Spender attribution.
 */
export const ProjectsDivisionsTeamTab: React.FC<ProjectsDivisionsTeamTabProps> = ({
  transactions,
  projects,
  divisions,
  teamMembers,
  knownProjectNames,
  selection,
  onSelect,
  onNavigateToProjects,
}) => {
  const [expandedDivisions, setExpandedDivisions] = useState<Set<string>>(() => new Set());
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(() => new Set());

  const toggleDivision = (div: string) => {
    setExpandedDivisions((prev) => {
      const next = new Set(prev);
      if (next.has(div)) next.delete(div);
      else next.add(div);
      return next;
    });
  };

  const toggleProject = (projId: string) => {
    setExpandedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(projId)) next.delete(projId);
      else next.add(projId);
      return next;
    });
  };

  // Division -> Project -> Sub-project Rollup + (No Project)
  const { divisionGroups, noProjectStats } = useMemo(() => {
    const parentProjects = projects.filter((p) => !p.parentId);
    const subByParentId = new Map<string, Project[]>();
    for (const p of projects) {
      if (p.parentId) {
        const list = subByParentId.get(p.parentId) || [];
        list.push(p);
        subByParentId.set(p.parentId, list);
      }
    }

    // Aggregate transactions by tag and tag:::subTag
    const projTotals = new Map<string, { income: number; expense: number; count: number }>();
    const subTotals = new Map<string, { income: number; expense: number; count: number }>();
    const unallocated = { income: 0, expense: 0, count: 0 };

    for (const t of transactions) {
      if (!t.tag || !knownProjectNames.has(t.tag)) {
        if (t.type === 'Income') unallocated.income += t.amount;
        else unallocated.expense += t.amount;
        unallocated.count += 1;
        continue;
      }
      const pEntry = projTotals.get(t.tag) || { income: 0, expense: 0, count: 0 };
      if (t.type === 'Income') pEntry.income += t.amount;
      else pEntry.expense += t.amount;
      pEntry.count += 1;
      projTotals.set(t.tag, pEntry);

      if (t.subTag) {
        const key = `${t.tag}:::${t.subTag}`;
        const sEntry = subTotals.get(key) || { income: 0, expense: 0, count: 0 };
        if (t.type === 'Income') sEntry.income += t.amount;
        else sEntry.expense += t.amount;
        sEntry.count += 1;
        subTotals.set(key, sEntry);
      }
    }

    // Group parent projects by division
    const groupMap = new Map<string, ProjectStats[]>();
    for (const d of divisions) {
      if (!groupMap.has(d)) groupMap.set(d, []);
    }

    for (const p of parentProjects) {
      const divName = p.division?.trim() || 'Unassigned Division';
      if (!groupMap.has(divName)) groupMap.set(divName, []);

      const totals = projTotals.get(p.name) || { income: 0, expense: 0, count: 0 };
      const subs = (subByParentId.get(p.id) || []).map((sub) => {
        const sTotals = subTotals.get(`${p.name}:::${sub.name}`) || {
          income: 0,
          expense: 0,
          count: 0,
        };
        return {
          project: sub,
          income: sTotals.income,
          expense: sTotals.expense,
          net: sTotals.income - sTotals.expense,
          count: sTotals.count,
        };
      });

      groupMap.get(divName)!.push({
        project: p,
        income: totals.income,
        expense: totals.expense,
        net: totals.income - totals.expense,
        count: totals.count,
        subProjects: subs.sort((a, b) => b.expense + b.income - (a.expense + a.income)),
      });
    }

    const groups: DivisionGroup[] = [];
    for (const [division, projList] of groupMap.entries()) {
      if (projList.length === 0) continue;
      let income = 0;
      let expense = 0;
      let count = 0;
      for (const item of projList) {
        income += item.income;
        expense += item.expense;
        count += item.count;
      }
      groups.push({
        division,
        projects: projList.sort((a, b) => b.expense + b.income - (a.expense + a.income)),
        income,
        expense,
        net: income - expense,
        count,
      });
    }

    return {
      divisionGroups: groups,
      noProjectStats: {
        ...unallocated,
        net: unallocated.income - unallocated.expense,
      },
    };
  }, [projects, transactions, divisions, knownProjectNames]);

  // Budget vs Actual Health
  const budgetHealthItems = useMemo(() => {
    const parentById = new Map(projects.map((p) => [p.id, p]));
    const budgeted = projects.filter((p) => typeof p.budget === 'number' && p.budget > 0);

    return budgeted
      .map((p) => {
        const parent = p.parentId ? parentById.get(p.parentId) : undefined;
        let spent = 0;
        for (const t of transactions) {
          if (t.type !== 'Expense') continue;
          if (parent) {
            if (t.tag === parent.name && t.subTag === p.name) spent += t.amount;
          } else {
            if (t.tag === p.name) spent += t.amount;
          }
        }
        const budget = p.budget || 0;
        const pct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
        return {
          project: p,
          parentName: parent?.name,
          spent,
          budget,
          remaining: budget - spent,
          pct,
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [projects, transactions]);

  // Team / Spender Attribution
  const spenderBreakdown = useMemo(() => {
    const memberByUserId = new Map<string, TeamMember>();
    for (const m of teamMembers) {
      if (m.userId) memberByUserId.set(m.userId, m);
      memberByUserId.set(m.id, m);
    }

    const map = new Map<
      string,
      { userId: string; name: string; designation: string; income: number; expense: number; count: number }
    >();
    let totalExpense = 0;

    for (const t of transactions) {
      const uid = t.createdByUserId || '__unassigned__';
      const member = t.createdByUserId ? memberByUserId.get(t.createdByUserId) : undefined;
      if (!map.has(uid)) {
        map.set(uid, {
          userId: uid,
          name: member?.name || (uid === '__unassigned__' ? 'Unassigned / Legacy' : 'Member'),
          designation: member?.designation || (uid === '__unassigned__' ? 'No user ID' : 'Team'),
          income: 0,
          expense: 0,
          count: 0,
        });
      }
      const entry = map.get(uid)!;
      if (t.type === 'Income') entry.income += t.amount;
      else {
        entry.expense += t.amount;
        totalExpense += t.amount;
      }
      entry.count += 1;
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        sharePct: totalExpense > 0 ? Math.round((item.expense / totalExpense) * 100) : 0,
      }))
      .sort((a, b) => b.expense - a.expense || b.count - a.count);
  }, [transactions, teamMembers]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Division -> Project -> Sub-project Hierarchy */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Divisions, Projects & Sub-projects
              </h2>
              <p className="text-[11px] text-slate-500">
                Click any division, project, sub-project, or (No Project) to inspect transactions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateToProjects}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-800 cursor-pointer"
          >
            <span>Manage Projects</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {divisionGroups.map((group) => {
            const isDivExpanded = expandedDivisions.has(group.division) || divisionGroups.length <= 2;
            const isDivSelected =
              selection?.kind === 'division' && selection.division === group.division;

            return (
              <div
                key={group.division}
                className="rounded-xl border border-slate-200 overflow-hidden"
              >
                {/* Division Header */}
                <div
                  className={`flex items-center justify-between gap-2 p-3 transition-colors ${
                    isDivSelected ? 'bg-amber-50' : 'bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleDivision(group.division)}
                      className="p-1 rounded-md hover:bg-slate-200/70 text-slate-500 cursor-pointer"
                      aria-label={`Toggle ${group.division}`}
                    >
                      {isDivExpanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSelect(
                          isDivSelected
                            ? null
                            : {
                                kind: 'division',
                                division: group.division,
                                projectNames: group.projects.map((p) => p.project.name),
                              }
                        )
                      }
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <span className="text-xs sm:text-sm font-bold text-slate-900 truncate block">
                        {group.division}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {group.projects.length} project{group.projects.length === 1 ? '' : 's'} ·{' '}
                        {group.count} entries
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 text-right shrink-0">
                    <div className="hidden sm:block">
                      <span className="text-[10px] text-slate-400 block">In / Out</span>
                      <span className="text-[11px] font-semibold text-slate-700 tabular-nums">
                        +{formatINR(group.income)} / -{formatINR(group.expense)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Net</span>
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          group.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatINR(group.net)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Project Rows */}
                {isDivExpanded && (
                  <div className="divide-y divide-slate-100 bg-white">
                    {group.projects.map((item) => {
                      const hasSubs = item.subProjects.length > 0;
                      const isProjExpanded = expandedProjects.has(item.project.id);
                      const isProjSelected =
                        selection?.kind === 'project' &&
                        selection.tag === item.project.name &&
                        !selection.subTag;

                      return (
                        <div key={item.project.id}>
                          <div
                            className={`flex items-center justify-between gap-2 px-3 py-2.5 pl-6 transition-colors ${
                              isProjSelected ? 'bg-amber-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {hasSubs ? (
                                <button
                                  type="button"
                                  onClick={() => toggleProject(item.project.id)}
                                  className="p-0.5 rounded hover:bg-slate-200/70 text-slate-400 cursor-pointer"
                                  aria-label={`Toggle ${item.project.name} sub-projects`}
                                >
                                  {isProjExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ) : (
                                <span className="w-4.5 shrink-0" />
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  onSelect(
                                    isProjSelected
                                      ? null
                                      : {
                                          kind: 'project',
                                          tag: item.project.name,
                                          label: item.project.name,
                                        }
                                  )
                                }
                                className="text-left min-w-0 flex items-center gap-1.5 cursor-pointer"
                              >
                                <span className="text-xs font-semibold text-slate-800 truncate">
                                  {item.project.name}
                                </span>
                                {item.project.completed && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 shrink-0">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    Done
                                  </span>
                                )}
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  ({item.count})
                                </span>
                              </button>
                            </div>

                            <div className="flex items-center gap-3 text-right shrink-0">
                              <span className="hidden sm:inline text-[11px] text-slate-500 tabular-nums">
                                +{formatINR(item.income)} / -{formatINR(item.expense)}
                              </span>
                              <span
                                className={`text-xs font-bold tabular-nums min-w-[72px] ${
                                  item.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {formatINR(item.net)}
                              </span>
                            </div>
                          </div>

                          {/* Sub-projects */}
                          {hasSubs && isProjExpanded && (
                            <div className="bg-slate-50/60 divide-y divide-slate-100">
                              {item.subProjects.map((sub) => {
                                const isSubSelected =
                                  selection?.kind === 'project' &&
                                  selection.tag === item.project.name &&
                                  selection.subTag === sub.project.name;

                                return (
                                  <button
                                    key={sub.project.id}
                                    type="button"
                                    onClick={() =>
                                      onSelect(
                                        isSubSelected
                                          ? null
                                          : {
                                              kind: 'project',
                                              tag: item.project.name,
                                              subTag: sub.project.name,
                                              label: `${item.project.name} → ${sub.project.name}`,
                                            }
                                      )
                                    }
                                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 pl-12 text-left transition-colors cursor-pointer ${
                                      isSubSelected ? 'bg-amber-50' : 'hover:bg-slate-100/70'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-[11px] font-semibold text-indigo-700 truncate">
                                        {sub.project.name}
                                      </span>
                                      {sub.project.completed && (
                                        <span className="text-[9px] font-semibold px-1 py-0.5 rounded bg-emerald-50 text-emerald-700">
                                          Done
                                        </span>
                                      )}
                                      <span className="text-[10px] text-slate-400">
                                        ({sub.count})
                                      </span>
                                    </div>
                                    <span
                                      className={`text-[11px] font-bold tabular-nums shrink-0 ${
                                        sub.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                      }`}
                                    >
                                      {formatINR(sub.net)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* (No Project) Bucket */}
          <button
            type="button"
            onClick={() =>
              onSelect(
                selection?.kind === 'no_project'
                  ? null
                  : { kind: 'no_project', label: '(No Project) Unallocated' }
              )
            }
            className={`w-full flex items-center justify-between gap-2 p-3 rounded-xl border transition-colors cursor-pointer ${
              selection?.kind === 'no_project'
                ? 'bg-amber-50 border-amber-300'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <FolderOpen className="w-4 h-4 text-slate-500 shrink-0" />
              <div className="text-left min-w-0">
                <span className="text-xs font-bold text-slate-800 block">
                  (No Project) / Unallocated
                </span>
                <span className="text-[10px] text-slate-500">
                  {noProjectStats.count} entries without an active project tag
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span
                className={`text-xs font-bold tabular-nums block ${
                  noProjectStats.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatINR(noProjectStats.net)}
              </span>
              <span className="text-[10px] text-slate-400 tabular-nums">
                +{formatINR(noProjectStats.income)} / -{formatINR(noProjectStats.expense)}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Bottom Row: Budget Health & Team / Spender Attribution */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {/* Budget vs. Actual Health */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Gauge className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Budget vs. Actual Health
              </h2>
              <p className="text-[11px] text-slate-500">
                Period outflow compared against configured project budgets
              </p>
            </div>
          </div>

          {budgetHealthItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No projects have a budget configured yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-72 overflow-y-auto no-scrollbar">
              {budgetHealthItems.map((item) => {
                const barColor =
                  item.pct > 100
                    ? 'bg-rose-500'
                    : item.pct >= 75
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
                const tag = item.parentName || item.project.name;
                const subTag = item.parentName ? item.project.name : undefined;
                const isSelected =
                  selection?.kind === 'project' &&
                  selection.tag === tag &&
                  selection.subTag === subTag;

                return (
                  <button
                    key={item.project.id}
                    type="button"
                    onClick={() =>
                      onSelect(
                        isSelected
                          ? null
                          : {
                              kind: 'project',
                              tag,
                              subTag,
                              label: subTag ? `${tag} → ${subTag}` : tag,
                            }
                      )
                    }
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 border-amber-300'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <span className="font-bold text-slate-900 truncate">
                        {subTag ? `${tag} → ${subTag}` : tag}
                      </span>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          item.pct > 100 ? 'text-rose-700' : 'text-slate-700'
                        }`}
                      >
                        {item.pct}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.min(item.pct, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500 mt-1 tabular-nums">
                      <span>Spent: {formatINR(item.spent)}</span>
                      <span>
                        {item.remaining >= 0
                          ? `Left: ${formatINR(item.remaining)}`
                          : `Over: ${formatINR(Math.abs(item.remaining))}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Team / Spender Attribution */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Team & Spender Breakdown
              </h2>
              <p className="text-[11px] text-slate-500">
                Outflow & entry volume by team member
              </p>
            </div>
          </div>

          {spenderBreakdown.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No transactions in this period.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto no-scrollbar">
              {spenderBreakdown.map((item) => {
                const isSelected =
                  selection?.kind === 'spender' && selection.userId === item.userId;

                return (
                  <button
                    key={item.userId}
                    type="button"
                    onClick={() =>
                      onSelect(
                        isSelected
                          ? null
                          : { kind: 'spender', userId: item.userId, name: item.name }
                      )
                    }
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 border-amber-300'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 truncate block">
                          {item.name}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {item.designation} · {item.count} entries
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-bold text-rose-700 tabular-nums block">
                          {formatINR(item.expense)}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {item.sharePct}% of spend
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${item.sharePct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
