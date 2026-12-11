import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Upload,
  Trash2,
  Database,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  FileText,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ArrowLeft,
  Repeat,
  Plus,
  FolderKanban,
  Users,
  UserPlus,
  Building2,
  Edit2,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  Account,
  Project,
  RecurringTransaction,
  TeamMember,
  Transaction,
  TransactionType,
} from '../types';
import { formatINR } from '../utils/formatters';
import { CompanyManagerView } from './CompanyManagerView';
import {
  type UserProfile,
  buildIndividualUserLink,
  parseIndividualUserLink,
  saveStoredExpenseCategories,
  saveStoredIncomeCategories,
} from '../utils/storage';
import {
  exportTransactionsToPDF,
  parseCSVToTransactions,
  transactionsToCSV,
} from '../utils/formatters';

interface SettingsViewProps {
  transactions: Transaction[];
  projects: Project[];
  incomeCategories: string[];
  expenseCategories: string[];
  userProfile: UserProfile;
  accounts?: Account[];
  activeAccount?: Account;
  currentUserId?: string;
  isCompanyAdmin?: boolean;
  isCompanyCreator?: boolean;
  onSelectAccount?: (accountId: string) => void;
  onAddAccount?: (name: string) => void;
  onUpdateAccount?: (account: Account) => void;
  onDeleteAccount?: (id: string) => void;
  onUpdateIncomeCategories: (cats: string[]) => void;
  onUpdateExpenseCategories: (cats: string[]) => void;
  onUpdateUserProfile: (profile: UserProfile) => void;
  onImportTransactions: (imported: Transaction[]) => void;
  onClearAllData: () => void;
  onResetToDefaults: () => void;
  recurringTransactions: RecurringTransaction[];
  onAddRecurring: (
    item: Omit<RecurringTransaction, 'id' | 'accountId' | 'createdAt' | 'lastGeneratedMonth'>
  ) => void;
  onEditRecurring?: (item: RecurringTransaction) => void;
  onDeleteRecurring: (id: string) => void;
  teamMembers: TeamMember[];
  onAddTeamMember: (member: Omit<TeamMember, 'id' | 'accountId' | 'createdAt'>) => void;
  onEditTeamMember?: (member: TeamMember) => void;
  onDeleteTeamMember: (id: string) => void;
  onRefreshTeamMembers?: () => void;
  onRefreshAccounts?: () => Promise<boolean>;
}

function formatDayOrdinal(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  transactions,
  projects,
  incomeCategories,
  expenseCategories,
  userProfile,
  accounts = [],
  activeAccount,
  currentUserId,
  isCompanyAdmin = true,
  isCompanyCreator = false,
  onSelectAccount,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onUpdateIncomeCategories,
  onUpdateExpenseCategories,
  onUpdateUserProfile,
  onImportTransactions,
  onClearAllData,
  onResetToDefaults,
  recurringTransactions,
  onAddRecurring,
  onEditRecurring,
  onDeleteRecurring,
  teamMembers,
  onAddTeamMember,
  onEditTeamMember,
  onDeleteTeamMember,
  onRefreshTeamMembers,
  onRefreshAccounts,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [newIncomeCat, setNewIncomeCat] = useState('');
  const [newExpenseCat, setNewExpenseCat] = useState('');
  const [notification, setNotification] = useState<string | null>(null);
  const [showRecurringPage, setShowRecurringPage] = useState(false);
  const [showTeamsPage, setShowTeamsPage] = useState(false);
  const [showCompanyProfilePage, setShowCompanyProfilePage] = useState(false);
  const [showCompanyDivisionsPage, setShowCompanyDivisionsPage] = useState(false);
  const [showCompanyManagerPage, setShowCompanyManagerPage] = useState(false);
  const [companyName, setCompanyName] = useState(activeAccount?.name || '');
  const [companyEmail, setCompanyEmail] = useState(activeAccount?.email || '');
  const [companyPhone, setCompanyPhone] = useState(activeAccount?.phone || '');
  const [companyTaxId, setCompanyTaxId] = useState(activeAccount?.taxId || '');
  const [companyAddress, setCompanyAddress] = useState(activeAccount?.address || '');
  const [newDivision, setNewDivision] = useState('');
  const [confirmDeleteCompany, setConfirmDeleteCompany] = useState(false);
  const [memberLinkInput, setMemberLinkInput] = useState('');
  const [memberNameInput, setMemberNameInput] = useState('');
  const [memberRoleInput, setMemberRoleInput] = useState<'admin' | 'spender'>('spender');
  const [openSections, setOpenSections] = useState({
    company: false,
    importExport: false,
    incomeCats: false,
    expenseCats: false,
    maintenance: false,
  });

  const groupedRecurringByDivision = useMemo(() => {
    const divisionMap = new Map<string, Map<string, RecurringTransaction[]>>();
    for (const item of recurringTransactions) {
      const projectName = item.tag || 'Project';
      const matchingProj = projects.find((p) => !p.parentId && p.name === projectName);
      const divisionName = matchingProj?.division || 'General / Unassigned';

      if (!divisionMap.has(divisionName)) {
        divisionMap.set(divisionName, new Map());
      }
      const projMap = divisionMap.get(divisionName)!;
      const existing = projMap.get(projectName);
      if (existing) {
        existing.push(item);
      } else {
        projMap.set(projectName, [item]);
      }
    }

    const configuredDivs = activeAccount?.divisions || [];
    const divKeys = Array.from(divisionMap.keys()).sort((a, b) => {
      if (a === 'General / Unassigned') return 1;
      if (b === 'General / Unassigned') return -1;
      const idxA = configuredDivs.indexOf(a);
      const idxB = configuredDivs.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    return divKeys.map((divisionName) => {
      const projEntries = Array.from(divisionMap.get(divisionName)!.entries()).sort(
        ([nameA], [nameB]) => {
          if (nameA === 'General Transactions' && nameB !== 'General Transactions') return -1;
          if (nameA !== 'General Transactions' && nameB === 'General Transactions') return 1;
          const projA = projects.find((p) => !p.parentId && p.name === nameA);
          const projB = projects.find((p) => !p.parentId && p.name === nameB);
          return (projA?.createdAt || 0) - (projB?.createdAt || 0) || nameA.localeCompare(nameB);
        }
      );

      return {
        divisionName,
        projects: projEntries.map(([projectName, items]) => [
          projectName,
          [...items].sort(
            (a, b) => a.dayOfMonth - b.dayOfMonth || (a.createdAt || 0) - (b.createdAt || 0)
          ),
        ] as [string, RecurringTransaction[]]),
      };
    });
  }, [recurringTransactions, projects, activeAccount?.divisions]);

  const topProjects = projects.filter((p) => !p.parentId);
  const [recType, setRecType] = useState<TransactionType>('Expense');
  const [recDay, setRecDay] = useState('7');
  const [recAmount, setRecAmount] = useState('');
  const [recTag, setRecTag] = useState(topProjects[0]?.name || '');
  const [recSubTag, setRecSubTag] = useState<string | null>(null);
  const [recCategory, setRecCategory] = useState(expenseCategories[0] || 'Rents');
  const [recDescription, setRecDescription] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [editingRecurring, setEditingRecurring] = useState<RecurringTransaction | null>(null);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);

  const handleRecTypeChange = (nextType: TransactionType) => {
    setRecType(nextType);
    const list = nextType === 'Income' ? incomeCategories : expenseCategories;
    if (!list.includes(recCategory)) {
      setRecCategory(list[0] || (nextType === 'Income' ? 'Salary' : 'Food'));
    }
  };

  const handleOpenAddRecurring = () => {
    setEditingRecurring(null);
    setRecType('Expense');
    setRecDay('7');
    setRecAmount('');
    setRecTag(topProjects[0]?.name || '');
    setRecSubTag(null);
    setRecCategory(expenseCategories[0] || 'Rents');
    setRecDescription('');
    setRecNotes('');
    setIsRecurringModalOpen(true);
  };

  const handleStartEditRecurring = (item: RecurringTransaction) => {
    setEditingRecurring(item);
    setRecType(item.type);
    setRecDay(String(item.dayOfMonth));
    setRecAmount(String(item.amount));
    setRecTag(item.tag || topProjects[0]?.name || 'General Transactions');
    setRecSubTag(item.subTag || null);
    setRecCategory(item.category);
    setRecDescription(item.description || '');
    setRecNotes(item.notes || '');
    setIsRecurringModalOpen(true);
  };

  const handleCancelEditRecurring = () => {
    setIsRecurringModalOpen(false);
    setEditingRecurring(null);
    setRecAmount('');
    setRecDescription('');
    setRecNotes('');
  };

  const handleCreateRecurring = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmt = parseFloat(recAmount);
    const parsedDay = Math.min(31, Math.max(1, parseInt(recDay, 10) || 1));
    if (isNaN(parsedAmt) || parsedAmt <= 0) {
      alert('Please enter a valid positive amount.');
      return;
    }

    if (editingRecurring && onEditRecurring) {
      onEditRecurring({
        ...editingRecurring,
        type: recType,
        dayOfMonth: parsedDay,
        amount: parsedAmt,
        tag: recTag || topProjects[0]?.name || 'General Transactions',
        subTag: recSubTag || null,
        category: recCategory || (recType === 'Income' ? 'Salary' : 'Food'),
        description: recDescription.trim(),
        notes: recNotes.trim(),
      });
      setIsRecurringModalOpen(false);
      setEditingRecurring(null);
      setRecAmount('');
      setRecDescription('');
      setRecNotes('');
      showNotification(`Updated recurring ${recType.toLowerCase()} for ${formatDayOrdinal(parsedDay)} of every month`);
      return;
    }

    onAddRecurring({
      type: recType,
      dayOfMonth: parsedDay,
      amount: parsedAmt,
      tag: recTag || topProjects[0]?.name || 'General Transactions',
      subTag: recSubTag || null,
      category: recCategory || (recType === 'Income' ? 'Salary' : 'Food'),
      description: recDescription.trim(),
      notes: recNotes.trim(),
    });

    setIsRecurringModalOpen(false);
    setRecAmount('');
    setRecDescription('');
    setRecNotes('');
    showNotification(`Recurring ${recType.toLowerCase()} added for ${formatDayOrdinal(parsedDay)} of every month`);
  };

  const handleOpenCompanyProfile = () => {
    setCompanyName(activeAccount?.name || '');
    setCompanyEmail(activeAccount?.email || '');
    setCompanyPhone(activeAccount?.phone || '');
    setCompanyTaxId(activeAccount?.taxId || '');
    setCompanyAddress(activeAccount?.address || '');
    setNewDivision('');
    setConfirmDeleteCompany(false);
    setShowCompanyProfilePage(true);
  };

  const handleSaveCompanyProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !onUpdateAccount) return;
    onUpdateAccount({
      ...activeAccount,
      name: companyName.trim() || activeAccount.name,
      email: companyEmail.trim(),
      phone: companyPhone.trim(),
      taxId: companyTaxId.trim(),
      address: companyAddress.trim(),
    });
    showNotification('Company profile updated');
  };

  const handleAddDivision = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDivision.trim();
    if (!trimmed || !activeAccount || !onUpdateAccount) return;
    const existing = activeAccount.divisions || [];
    if (existing.includes(trimmed)) return;
    onUpdateAccount({
      ...activeAccount,
      divisions: [...existing, trimmed],
    });
    setNewDivision('');
    showNotification(`Added division: ${trimmed}`);
  };

  const handleRemoveDivision = (division: string) => {
    if (!activeAccount || !onUpdateAccount) return;
    const existing = activeAccount.divisions || [];
    const updatedDivisions = existing.filter((d) => d !== division);
    onUpdateAccount({
      ...activeAccount,
      divisions: updatedDivisions,
    });
    showNotification(`Removed division: ${division}`);
  };

  const handleMemberLinkChange = (value: string) => {
    setMemberLinkInput(value);
    const parsed = parseIndividualUserLink(value);
    if (parsed.name && !memberNameInput.trim()) {
      setMemberNameInput(parsed.name);
    }
  };

  const handleCreateTeamMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberLinkInput.trim()) return;
    const parsed = parseIndividualUserLink(memberLinkInput);
    if (!parsed.userId) return;
    onAddTeamMember({
      userId: parsed.userId,
      userLink: parsed.userLink,
      name: memberNameInput.trim() || parsed.name || 'Team Member',
      designation: '',
      role: memberRoleInput,
    });
    setMemberLinkInput('');
    setMemberNameInput('');
    setMemberRoleInput('spender');
    showNotification('Team member added');
  };

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  // PDF Export
  const handleExportPDF = () => {
    if (transactions.length === 0) {
      alert('No transactions available to export as PDF.');
      return;
    }
    exportTransactionsToPDF(transactions, userProfile);
    showNotification('Preparing PDF statement...');
  };

  // CSV Export
  const handleExportCSV = () => {
    const csv = transactionsToCSV(transactions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Personal_Accounting_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    showNotification('CSV exported successfully (100% compatible with Google Sheets)');
  };

  // JSON Full Backup
  const handleExportJSON = () => {
    const backup = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      userProfile,
      projects,
      incomeCategories,
      expenseCategories,
      transactions,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Personal_Accounting_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    showNotification('Complete JSON backup downloaded');
  };

  // CSV Import
  const handleCSVFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;
      try {
        const parsed = parseCSVToTransactions(content) as Transaction[];
        if (parsed.length === 0) {
          alert('No valid transactions found in the uploaded CSV.');
          return;
        }
        onImportTransactions(parsed);
        showNotification(`Successfully imported ${parsed.length} transactions from CSV!`);
      } catch (err) {
        alert('Failed to parse CSV: ' + err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // JSON Restore
  const handleJSONFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;
      try {
        const data = JSON.parse(content);
        if (data.transactions && Array.isArray(data.transactions)) {
          onImportTransactions(data.transactions);
          if (data.incomeCategories) onUpdateIncomeCategories(data.incomeCategories);
          if (data.expenseCategories) onUpdateExpenseCategories(data.expenseCategories);
          if (data.userProfile) onUpdateUserProfile(data.userProfile);
          showNotification('Backup restored successfully!');
        } else {
          alert('Invalid backup file format.');
        }
      } catch (err) {
        alert('Invalid JSON file: ' + err);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Add Income Cat
  const handleAddIncomeCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIncomeCat.trim() || incomeCategories.includes(newIncomeCat.trim())) return;
    const updated = [...incomeCategories, newIncomeCat.trim()];
    onUpdateIncomeCategories(updated);
    saveStoredIncomeCategories(updated);
    setNewIncomeCat('');
    showNotification(`Added income category: ${newIncomeCat}`);
  };

  // Remove Income Cat
  const handleRemoveIncomeCategory = (cat: string) => {
    if (incomeCategories.length <= 1) return;
    const updated = incomeCategories.filter((c) => c !== cat);
    onUpdateIncomeCategories(updated);
    saveStoredIncomeCategories(updated);
  };

  // Add Expense Cat
  const handleAddExpenseCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpenseCat.trim() || expenseCategories.includes(newExpenseCat.trim())) return;
    const updated = [...expenseCategories, newExpenseCat.trim()];
    onUpdateExpenseCategories(updated);
    saveStoredExpenseCategories(updated);
    setNewExpenseCat('');
    showNotification(`Added expense category: ${newExpenseCat}`);
  };

  // Remove Expense Cat
  const handleRemoveExpenseCategory = (cat: string) => {
    if (expenseCategories.length <= 1) return;
    const updated = expenseCategories.filter((c) => c !== cat);
    onUpdateExpenseCategories(updated);
    saveStoredExpenseCategories(updated);
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-12 animate-fade-in max-w-5xl mx-auto">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-semibold animate-fade-in max-w-[90vw]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {showCompanyManagerPage ? (
        /* Company Accounts Manager Embedded Page */
        <CompanyManagerView
          userName={userProfile.name}
          userCode={buildIndividualUserLink(currentUserId || '', userProfile.name)}
          accounts={accounts}
          activeAccountId={activeAccount?.id}
          teamMembers={teamMembers}
          currentUserId={currentUserId}
          isInsideSettings={true}
          onBack={() => setShowCompanyManagerPage(false)}
          onSelectCompany={(companyId) => {
            if (onSelectAccount) onSelectAccount(companyId);
            setShowCompanyManagerPage(false);
            showNotification('Switched company account');
          }}
          onCreateCompany={(companyName) => {
            if (onAddAccount) onAddAccount(companyName);
            setShowCompanyManagerPage(false);
            showNotification(`Created company "${companyName}"`);
          }}
          onDeleteCompany={(companyId) => {
            if (onDeleteAccount) onDeleteAccount(companyId);
            showNotification('Deleted company');
          }}
          onRefreshCompanies={onRefreshAccounts}
        />
      ) : showCompanyProfilePage ? (
        /* Company Profile Full Page */
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCompanyProfilePage(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <Building2 className="w-5 h-5 text-blue-600 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Company Profile
              </h2>
            </div>
          </div>

          {/* Company Profile Form */}
          <form onSubmit={handleSaveCompanyProfile} className="space-y-3 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80">
            {!isCompanyAdmin && (
              <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Read-only: Only the Company Admin can edit the company profile.
              </p>
            )}
            <fieldset disabled={!isCompanyAdmin} className="space-y-3 disabled:opacity-75">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Acme Builders Pvt Ltd"
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tax / GST ID
                </label>
                <input
                  type="text"
                  value={companyTaxId}
                  onChange={(e) => setCompanyTaxId(e.target.value)}
                  placeholder="e.g. 29ABCDE1234F1Z5"
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={companyEmail}
                  onChange={(e) => setCompanyEmail(e.target.value)}
                  placeholder="accounts@company.com"
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Phone
                </label>
                <input
                  type="text"
                  value={companyPhone}
                  onChange={(e) => setCompanyPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Address
                </label>
                <textarea
                  rows={2}
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  placeholder="Company office address"
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>
            </div>

            {isCompanyAdmin && (
              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                {activeAccount && onDeleteAccount ? (
                  confirmDeleteCompany ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteCompany(false);
                          setShowCompanyProfilePage(false);
                          onDeleteAccount(activeAccount.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Confirm Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCompany(false)}
                        className="px-2.5 py-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCompany(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Company</span>
                    </button>
                  )
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Save Company Profile
                </button>
              </div>
            )}
            </fieldset>
          </form>
        </div>
      ) : showCompanyDivisionsPage ? (
        /* Company Divisions Full Page */
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCompanyDivisionsPage(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <FolderKanban className="w-5 h-5 text-indigo-600 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Company Divisions
              </h2>
            </div>
          </div>

          <div className="space-y-3 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80">
            {!isCompanyAdmin ? (
              <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Read-only: Only the Company Admin can add or remove divisions.
              </p>
            ) : (
            <form onSubmit={handleAddDivision} className="flex gap-2">
              <input
                type="text"
                value={newDivision}
                onChange={(e) => setNewDivision(e.target.value)}
                placeholder="Add division (e.g. Construction, Operations)..."
                className="grow px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl focus:outline-hidden font-medium"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0"
              >
                Add
              </button>
            </form>
            )}

            {(activeAccount?.divisions || []).length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No divisions added yet for this company.
              </p>
            ) : (
              <div className="space-y-2">
                {(activeAccount?.divisions || []).map((div) => {
                  const divProjects = projects.filter((p) => !p.parentId && p.division === div);
                  return (
                    <div
                      key={div}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-slate-200"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{div}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {divProjects.length === 0
                            ? 'No projects assigned'
                            : `${divProjects.length} ${divProjects.length === 1 ? 'project' : 'projects'}: ${divProjects.map((p) => p.name).join(', ')}`}
                        </p>
                      </div>
                      {isCompanyAdmin && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDivision(div)}
                          className="p-1 rounded-lg hover:text-rose-600 hover:bg-rose-50 cursor-pointer text-slate-400 shrink-0"
                          aria-label={`Remove division ${div}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : showRecurringPage ? (
        /* Recurring Transactions Full Page */
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowRecurringPage(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <Repeat className="w-5 h-5 text-indigo-600 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Recurring Transactions
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              Auto-generated monthly
            </span>
          </div>

          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleOpenAddRecurring}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Add Recurring Transaction</span>
              </button>
            </div>

            {groupedRecurringByDivision.length === 0 && (
              <div className="text-center py-8 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
                <p className="text-xs text-slate-500">
                  No recurring transactions yet. Tap &ldquo;Add Recurring Transaction&rdquo; to create one.
                </p>
              </div>
            )}

            {isRecurringModalOpen &&
              createPortal(
                <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 pb-20 sm:pb-4">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 sm:p-6 animate-fade-in max-h-[85dvh] overflow-y-auto space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <Repeat className="w-4 h-4 text-indigo-600 shrink-0" />
                        <h3 className="text-sm sm:text-base font-bold text-slate-900">
                          {editingRecurring ? 'Edit Recurring Transaction' : 'Add Recurring Transaction'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={handleCancelEditRecurring}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                        aria-label="Close modal"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

            <form onSubmit={handleCreateRecurring} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleRecTypeChange('Income')}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    recType === 'Income'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Income
                </button>
                <button
                  type="button"
                  onClick={() => handleRecTypeChange('Expense')}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    recType === 'Expense'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Expense
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Day of Month (1–31) *
                  </label>
                  <select
                    value={recDay}
                    onChange={(e) => setRecDay(e.target.value)}
                    className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-semibold text-slate-800"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={String(d)}>
                        {formatDayOrdinal(d)} of every month
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={recAmount}
                    onChange={(e) => setRecAmount(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-semibold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Project *
                  </label>
                  <select
                    value={recSubTag ? `${recTag}:::${recSubTag}` : recTag}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.includes(':::')) {
                        const [pName, sName] = val.split(':::');
                        setRecTag(pName);
                        setRecSubTag(sName);
                      } else {
                        setRecTag(val);
                        setRecSubTag(null);
                      }
                    }}
                    className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-semibold text-slate-800"
                  >
                    {topProjects.map((p) => {
                      const children = projects.filter((sub) => sub.parentId === p.id);
                      return (
                        <React.Fragment key={p.id}>
                          <option value={p.name}>{p.name}</option>
                          {children.map((sub) => (
                            <option key={sub.id} value={`${p.name}:::${sub.name}`}>
                              ↳ {p.name} / {sub.name}
                            </option>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Category *
                  </label>
                  <select
                    value={recCategory}
                    onChange={(e) => setRecCategory(e.target.value)}
                    className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-semibold text-slate-800"
                  >
                    {(recType === 'Income' ? incomeCategories : expenseCategories).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={recDescription}
                    onChange={(e) => setRecDescription(e.target.value)}
                    placeholder="e.g. Monthly office rent, Salary"
                    className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={recNotes}
                    onChange={(e) => setRecNotes(e.target.value)}
                    placeholder="Optional reference notes"
                    className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCancelEditRecurring}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingRecurring ? 'Save Changes' : 'Add Recurring Transaction'}</span>
                </button>
              </div>
            </form>
                  </div>
                </div>,
                document.body
              )}

            {groupedRecurringByDivision.length > 0 && (
              <div className="space-y-4">
                {groupedRecurringByDivision.map(({ divisionName, projects: divProjects }) => (
                  <div
                    key={divisionName}
                    className="rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-3 space-y-2.5"
                  >
                    <div className="flex items-center gap-2 px-1">
                      <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                      <h3 className="text-xs sm:text-sm font-bold text-indigo-900 truncate">
                        {divisionName}
                      </h3>
                    </div>

                    <div className="space-y-2.5">
                      {divProjects.map(([projectName, items]) => (
                        <div
                          key={`${divisionName}-${projectName}`}
                          className="rounded-xl border border-slate-200/90 bg-slate-50/60 overflow-hidden"
                        >
                          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-100/80 border-b border-slate-200/80">
                            <div className="flex items-center gap-2 min-w-0">
                              <FolderKanban className="w-4 h-4 text-indigo-600 shrink-0" />
                              <h4 className="text-xs font-bold text-slate-900 truncate">
                                {projectName}
                              </h4>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-600 shrink-0">
                              {items.length}
                            </span>
                          </div>

                          <div className="divide-y divide-slate-200/70">
                            {items.map((item) => (
                              <div
                                key={item.id}
                                className={`p-3 text-xs space-y-1.5 border-l-4 ${
                                  item.type === 'Income'
                                    ? 'bg-emerald-50/40 border-l-emerald-500'
                                    : 'bg-rose-50/40 border-l-rose-500'
                                }`}
                              >
                                {/* Top row: Schedule on one line + Edit/Delete top-right */}
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 whitespace-nowrap">
                                    {formatDayOrdinal(item.dayOfMonth)} of every month
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditRecurring(item)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                                      title="Edit recurring transaction"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteRecurring(item.id)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                      title="Delete recurring transaction"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Bottom row: Category + Description left, Amount bottom-right */}
                                <div className="flex items-end justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-slate-700 font-medium">
                                        {item.category}
                                      </span>
                                      {item.subTag && (
                                        <>
                                          <span className="text-slate-400">•</span>
                                          <span className="font-semibold text-indigo-700">
                                            {item.subTag}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    {(item.description || item.notes) && (
                                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                        {item.description}
                                        {item.description && item.notes ? ' — ' : ''}
                                        {item.notes}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`font-bold tabular-nums shrink-0 ${
                                      item.type === 'Income' ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {formatINR(item.amount)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : showTeamsPage ? (
        /* Teams Full Page */
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowTeamsPage(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <Users className="w-5 h-5 text-emerald-600 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Teams management
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {onRefreshTeamMembers && (
                <button
                  type="button"
                  onClick={() => {
                    onRefreshTeamMembers();
                    showNotification('Syncing team members with cloud...');
                  }}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-slate-100 cursor-pointer"
                  title="Refresh team members from cloud"
                  aria-label="Refresh team members"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="text-[11px] font-semibold text-slate-500">
                Members &amp; Access Roles
              </span>
            </div>
          </div>

          {/* Add Team Member Form */}
          {!isCompanyAdmin ? (
            <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              Read-only: Only the Company Admin can add or remove team members.
            </p>
          ) : (
          <form
            onSubmit={handleCreateTeamMember}
            className="space-y-3 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  16-Digit Individual User Code or User ID *
                </label>
                <input
                  type="text"
                  required
                  value={memberLinkInput}
                  onChange={(e) => handleMemberLinkChange(e.target.value)}
                  placeholder="Enter 16-digit code (e.g. 4821-3920-1923-8472) or User ID"
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Member Name
                </label>
                <input
                  type="text"
                  value={memberNameInput}
                  onChange={(e) => setMemberNameInput(e.target.value)}
                  placeholder="e.g. Ravi Kumar (auto-filled from link)"
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Access Level *
                </label>
                <select
                  value={memberRoleInput}
                  onChange={(e) => setMemberRoleInput(e.target.value as 'admin' | 'spender')}
                  className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-slate-200 rounded-xl font-semibold text-slate-800"
                >
                  <option value="admin">Admin (Full company & project management)</option>
                  <option value="spender">Spender (Transactions under assigned project only)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Team Member</span>
              </button>
            </div>
          </form>
          )}

          {/* Team Members List */}
          {(() => {
            // Guarantee that if this company has an owner/creator, they are present in the list even before async cloud sync
            let displayMembers = [...teamMembers];
            if (activeAccount?.ownerId) {
              const hasOwner = displayMembers.some((m) => m.userId === activeAccount.ownerId);
              if (!hasOwner) {
                const ownerName = activeAccount.name.includes(' ') ? userProfile.name : userProfile.name || 'Admin';
                displayMembers = [
                  {
                    id: `tm-owner-${activeAccount.id}`,
                    accountId: activeAccount.id,
                    userId: activeAccount.ownerId,
                    userLink: buildIndividualUserLink(activeAccount.ownerId, ownerName),
                    name: ownerName,
                    designation: '',
                    role: 'admin',
                    createdAt: activeAccount.createdAt || Date.now(),
                  },
                  ...displayMembers,
                ];
              }
            }

            if (displayMembers.length === 0) {
              return (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No team members added yet. Paste a member&apos;s individual user link above and assign their designation.
                </div>
              );
            }

            return (
              <div className="space-y-2">
                {displayMembers.map((member, index) => {
                  const isCompanyCreator = activeAccount?.ownerId && member.userId === activeAccount.ownerId;
                  const effectiveRole = isCompanyCreator ? 'admin' : (member.role || 'spender');
                  const idNumber = index + 1;

                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{member.name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-200/90 text-slate-700 text-[10px] font-bold font-mono">
                            id.no: {idNumber}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 mt-1 truncate">
                          {member.userLink || member.userId}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {/* Role Dropdown */}
                        {isCompanyCreator ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                            Admin (Creator)
                          </span>
                        ) : isCompanyAdmin && onEditTeamMember ? (
                          <select
                            value={effectiveRole}
                            onChange={(e) => {
                              const nextRole = e.target.value as 'admin' | 'spender';
                              onEditTeamMember({
                                ...member,
                                role: nextRole,
                              });
                              showNotification(`Updated ${member.name} access to ${nextRole === 'admin' ? 'Admin' : 'Spender'}`);
                            }}
                            className={`px-2.5 py-1 text-xs rounded-lg border font-bold cursor-pointer transition-colors ${
                              effectiveRole === 'admin'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            <option value="admin">Admin</option>
                            <option value="spender">Spender</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              effectiveRole === 'admin'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {effectiveRole === 'admin' ? 'Admin' : 'Spender'}
                          </span>
                        )}

                        {isCompanyAdmin && !isCompanyCreator && (
                          <button
                            type="button"
                            onClick={() => onDeleteTeamMember(member.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                            title="Remove team member"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      ) : (
        <>
          {/* Company Card */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
            <button
              type="button"
              onClick={() => toggleSection('company')}
              aria-expanded={openSections.company}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-indigo-600 shrink-0" />
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Company management
                </h2>
              </div>
              {openSections.company ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>

            {openSections.company && (
              <div className="space-y-2.5 pt-4 mt-3 border-t border-slate-100">
                {/* Company Accounts (Manager) Navigation Card */}
                <button
                  type="button"
                  onClick={() => setShowCompanyManagerPage(true)}
                  className="w-full bg-slate-50/70 hover:bg-slate-100/80 p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 block">
                        Company Accounts
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        Switch company or create another company account
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {/* Company Profile Navigation Card */}
                <button
                  type="button"
                  onClick={handleOpenCompanyProfile}
                  className="w-full bg-slate-50/70 hover:bg-slate-100/80 p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      Company Profile
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {/* Company Divisions Navigation Card */}
                <button
                  type="button"
                  onClick={() => {
                    setNewDivision('');
                    setShowCompanyDivisionsPage(true);
                  }}
                  className="w-full bg-slate-50/70 hover:bg-slate-100/80 p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <FolderKanban className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      Company Divisions
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {/* Teams Navigation Card */}
                <button
                  type="button"
                  onClick={() => {
                    if (onRefreshTeamMembers) onRefreshTeamMembers();
                    setShowTeamsPage(true);
                  }}
                  className="w-full bg-slate-50/70 hover:bg-slate-100/80 p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      Teams management
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                {/* Recurring Transactions Navigation Card */}
                <button
                  type="button"
                  onClick={() => setShowRecurringPage(true)}
                  className="w-full bg-slate-50/70 hover:bg-slate-100/80 p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Repeat className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold text-slate-900">
                      Recurring Transactions
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </div>
            )}
          </div>

          {/* Import / Export Card */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection('importExport')}
          aria-expanded={openSections.importExport}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Import/export
            </h2>
          </div>
          {openSections.importExport ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {openSections.importExport && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3 pt-4 mt-3 border-t border-slate-100">
          {/* Export as PDF */}
          <button
            onClick={handleExportPDF}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-bold transition-all cursor-pointer"
          >
            <FileText className="w-4 h-4 shrink-0 text-rose-600" />
            <span className="truncate">export as PDF</span>
          </button>

          {/* Export CSV */}
          <button
            onClick={handleExportCSV}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="truncate">Export CSV</span>
          </button>

          {/* Import CSV */}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span className="truncate">Import CSV</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleCSVFileChange}
            accept=".csv"
            className="hidden"
          />

          {/* Backup JSON */}
          <button
            onClick={handleExportJSON}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold transition-all cursor-pointer"
          >
            <Database className="w-4 h-4 shrink-0" />
            <span className="truncate">Backup (JSON)</span>
          </button>

          {/* Restore JSON */}
          <button
            onClick={() => jsonInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span className="truncate">Restore (JSON)</span>
          </button>
          <input
            type="file"
            ref={jsonInputRef}
            onChange={handleJSONFileChange}
            accept=".json"
            className="hidden"
          />
        </div>
        )}
      </div>

      {/* Categories Management */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-start">
        {/* Income Categories */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => toggleSection('incomeCats')}
            aria-expanded={openSections.incomeCats}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <h3 className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Income Categories
            </h3>
            {openSections.incomeCats ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {openSections.incomeCats && (
          <div className="pt-4 mt-3 border-t border-slate-100">
            {isCompanyAdmin ? (
            <form onSubmit={handleAddIncomeCategory} className="flex gap-2 mb-4">
              <input
                type="text"
                value={newIncomeCat}
                onChange={(e) => setNewIncomeCat(e.target.value)}
                placeholder="New income category..."
                className="grow px-3 py-2 text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden font-medium"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0"
              >
                Add
              </button>
            </form>
            ) : (
              <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mb-3">
                Read-only: Only the Company Admin can add or remove categories.
              </p>
            )}

            <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto p-1 no-scrollbar">
              {incomeCategories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold"
                >
                  <span>{cat}</span>
                  {isCompanyAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRemoveIncomeCategory(cat)}
                      className="p-0.5 hover:text-rose-600 cursor-pointer text-slate-400"
                      aria-label={`Remove category ${cat}`}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
          )}
        </div>

        {/* Expense Categories */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => toggleSection('expenseCats')}
            aria-expanded={openSections.expenseCats}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <h3 className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              Expense Categories
            </h3>
            {openSections.expenseCats ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {openSections.expenseCats && (
          <div className="pt-4 mt-3 border-t border-slate-100">
            {isCompanyAdmin ? (
            <form onSubmit={handleAddExpenseCategory} className="flex gap-2 mb-4">
              <input
                type="text"
                value={newExpenseCat}
                onChange={(e) => setNewExpenseCat(e.target.value)}
                placeholder="New expense category..."
                className="grow px-3 py-2 text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden font-medium"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0"
              >
                Add
              </button>
            </form>
            ) : (
              <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mb-3">
                Read-only: Only the Company Admin can add or remove categories.
              </p>
            )}

            <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto p-1 no-scrollbar">
              {expenseCategories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold"
                >
                  <span>{cat}</span>
                  {isCompanyAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRemoveExpenseCategory(cat)}
                      className="p-0.5 hover:text-rose-600 cursor-pointer text-slate-400"
                      aria-label={`Remove category ${cat}`}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
          )}
        </div>
      </div>

      {/* Data Reset & Maintenance (Restricted strictly to company creator) */}
      {isCompanyCreator && (
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-rose-200 shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection('maintenance')}
          aria-expanded={openSections.maintenance}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-rose-900">Data Reset & Maintenance</h3>
          </div>
          {openSections.maintenance ? (
            <ChevronUp className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-rose-400 shrink-0" />
          )}
        </button>

        {openSections.maintenance && (
        <div className="pt-4 border-t border-slate-100 mt-3 space-y-3">
          <div className="text-[11px] text-slate-600 bg-rose-50/50 border border-rose-100 rounded-xl p-2.5 space-y-1">
            <p>
              <span className="font-bold text-rose-800">Clear All Data:</span> Removes all Transactions and Recurring Transactions.
            </p>
            <p>
              <span className="font-bold text-amber-800">Reset:</span> Resets Teams, Projects, Income Categories, and Expense Categories.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'WARNING: This will permanently delete all Transactions and Recurring Transactions for this account. This cannot be undone.'
                )
              ) {
                onClearAllData();
                showNotification('Transactions and recurring transactions cleared');
              }
            }}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold transition-all cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Clear All Data</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'WARNING: This will reset Teams, Projects, Income Categories, and Expense Categories back to their default state. This cannot be undone.'
                )
              ) {
                onResetToDefaults();
                showNotification('Teams, projects, and categories reset');
              }
            }}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Reset</span>
          </button>
          </div>
        </div>
        )}
      </div>
      )}
        </>
      )}
    </div>
  );
};
