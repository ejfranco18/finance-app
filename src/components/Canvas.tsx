import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { auth } from '../lib/firebaseClient';
import {
  TransactionFormModal,
  AssetLiabilityFormModal,
  PeriodConfigFormModal,
  AccountFormModal,
  StockHoldingFormModal,
  SellStockHoldingModal,
  CategoriesManagerModal,
  InitialTransactionDraft,
  EditablePatrimonyItem,
  CategoryOption,
} from './FinanceForms';
import { AIAssistantModal } from './AIAssistantModal';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Scale,
  Rocket,
  Shield,
  Calendar,
  Plus,
  LogOut,
  Building,
  Trash2,
  Pencil,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Tags,
  Search,
  X,
} from 'lucide-react';
import styles from './Canvas.module.css';

interface CanvasPreviewProps {
  onLogout: () => void;
  userId?: string;
}

interface AccountRecord {
  id: string;
  name: string;
  type: string;
  currency: string;
  initial_balance: string;
  current_balance: string;
  reconciled_balance?: string | null;
  reconciled_at?: string | null;
  annual_interest_rate?: string | number;
  accumulated_interest?: string | number;
  last_interest_date?: string | null;
  is_active: boolean;
}

// Retención en la fuente Colombia (0,055 UVT 2026 = $2.880,57 COP/día · tarifa 7% en cuentas Nu)
const COLOMBIA_RETEFUENTE_DAILY_THRESHOLD_COP = 2880.57;
const COLOMBIA_RETEFUENTE_RATE = 0.07;

function isNuCopAccount(acc: AccountRecord): boolean {
  return acc.currency === 'COP' && /(^|\s)(nu|nubank)(\s|$)/i.test((acc.name || '').trim());
}

function getRoundedDailyGrossRate(annualRate: number): number {
  if (annualRate <= 0) return 0;
  return Number((Math.pow(1 + annualRate / 100, 1 / 365) - 1).toFixed(8));
}

function getAccountReconciliation(acc: AccountRecord, allAccounts: AccountRecord[] = []) {
  const calculated = Number(acc.current_balance || 0);
  const hasReconciled =
    acc.reconciled_balance !== null &&
    acc.reconciled_balance !== undefined &&
    acc.reconciled_balance !== '';
  const bankBalance = hasReconciled ? Number(acc.reconciled_balance) : null;
  const diff =
    bankBalance !== null && Number.isFinite(bankBalance)
      ? Number((bankBalance - calculated).toFixed(2))
      : null;
  const isDiscrepant = diff !== null && Math.abs(diff) >= 0.01;
  const isMatched = diff !== null && Math.abs(diff) < 0.01;

  const annualRate = Number(acc.annual_interest_rate || 0);
  const accumulatedInterest = Number(acc.accumulated_interest || 0);
  const dailyGrossRate = getRoundedDailyGrossRate(annualRate);

  const pool = allAccounts.length > 0 ? allAccounts : [acc];
  const isNu = isNuCopAccount(acc);
  const totalNuDailyGrossYield = isNu
    ? pool.reduce((sum, item) => {
        if (!item.is_active || !isNuCopAccount(item)) return sum;
        const bal = Number(item.current_balance || 0);
        const rate = Number(item.annual_interest_rate || 0);
        if (bal <= 0 || rate <= 0) return sum;
        return sum + bal * getRoundedDailyGrossRate(rate);
      }, 0)
    : 0;

  const appliesWithholdingTax =
    isNu && totalNuDailyGrossYield >= COLOMBIA_RETEFUENTE_DAILY_THRESHOLD_COP;
  const dailyRateFactor = appliesWithholdingTax
    ? dailyGrossRate * (1 - COLOMBIA_RETEFUENTE_RATE)
    : dailyGrossRate;
  const estimatedDailyGain =
    annualRate > 0 && calculated > 0
      ? Number((calculated * dailyRateFactor).toFixed(2))
      : 0;

  return {
    calculated,
    hasReconciled,
    bankBalance,
    diff,
    isDiscrepant,
    isMatched,
    annualRate,
    accumulatedInterest,
    dailyRateFactor,
    appliesWithholdingTax,
    estimatedDailyGain,
  };
}

interface MonthlyCanvasRecord {
  month: string;
  fixed_income: string;
  variable_income: string;
  total_income: string;
  total_expenses: string;
  total_savings: string;
  total_investments: string;
  total_debt_payments: string;
}

interface NetWorthRecord {
  liquid_assets: string;
  fixed_assets: string;
  total_assets: string;
  total_liabilities: string;
  net_worth: string;
}

interface PortfolioRecord {
  id: string;
  account_id: string;
  account_name: string;
  ticker: string;
  security_name: string;
  shares: string;
  average_buy_price: string;
  purchase_date?: string;
  current_price: string;
  total_cost_basis: string;
  current_market_value: string;
  unrealized_pnl: string;
  pnl_percentage: string;
  currency: string;
  last_price_update?: string;
}

interface TaxonomySubcategoryRecord {
  name: string;
  amount: string | number;
  transactions_count: number;
}

interface TaxonomyRecord {
  category_name: string;
  category_type: string;
  subcategories_count: number;
  amount: string;
  subcategories?: TaxonomySubcategoryRecord[];
}

interface TransactionRecord {
  id: string;
  date: string;
  month: string;
  description: string;
  amount: string;
  destination_amount?: string | null;
  currency: string;
  category_type: string;
  category_name: string;
  sub_category_name: string;
  account_id: string;
  account_name: string;
  destination_account_id: string | null;
  destination_account_name: string | null;
  is_recurring?: boolean;
}

interface AssetRecord {
  id: string;
  name: string;
  type: string;
  estimated_value: string;
  currency: string;
  updated_at?: string;
}

interface LiabilityRecord {
  id: string;
  name: string;
  type: string;
  original_amount: string;
  current_balance: string;
  interest_rate: string;
  currency: string;
  updated_at?: string;
}

interface CanvasDashboardResponse {
  settings: {
    main_currency: string;
    exchange_rate_cop_usd: string;
    ai_provider: string;
  };
  accounts: AccountRecord[];
  netWorth: NetWorthRecord;
  monthlyCanvas: MonthlyCanvasRecord[];
  portfolio: PortfolioRecord[];
  taxonomy: TaxonomyRecord[];
  transactions: TransactionRecord[];
  assets?: AssetRecord[];
  liabilities?: LiabilityRecord[];
  categories?: CategoryOption[];
}

const CATEGORY_COLORS = [
  '#10b981',
  '#06b9d4',
  '#a855f7',
  '#f59e0b',
  '#f43f5e',
  '#3b82f6',
  '#14b8a6',
  '#ec4899',
  '#84cc16',
];

const MONTH_NAMES: Record<string, string> = {
  '01': 'Enero',
  '02': 'Febrero',
  '03': 'Marzo',
  '04': 'Abril',
  '05': 'Mayo',
  '06': 'Junio',
  '07': 'Julio',
  '08': 'Agosto',
  '09': 'Septiembre',
  '10': 'Octubre',
  '11': 'Noviembre',
  '12': 'Diciembre',
};

function formatNumberCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCurrencyCOP(value: number): string {
  return `$ ${formatNumberCOP(value)}`;
}

export function formatCurrencyUSD(value: number): string {
  return `US$${new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

function formatCompactMillionsCOP(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(1)}M`;
  }
  return formatCurrencyCOP(value);
}

const SHORT_MONTH_NAMES: Record<string, string> = {
  '01': 'ene',
  '02': 'feb',
  '03': 'mar',
  '04': 'abr',
  '05': 'may',
  '06': 'jun',
  '07': 'jul',
  '08': 'ago',
  '09': 'sep',
  '10': 'oct',
  '11': 'nov',
  '12': 'dic',
};

type FlowViewMode = 'calendar' | 'paycycle';
type PayCycleCutoff = 'auto' | number;

interface CashFlowRow {
  rawMonth: string;
  month: string;
  rangeLabel: string;
  isCurrent: boolean;
  isPartial: boolean;
  ingresos: number;
  gastos: number;
  balanceMes: number;
  tasaAhorro: number;
  balanceAcumulado: number;
  ahorroMes: number;
  directToSavings: number;
  remanenteLibre: number;
  transactions: TransactionRecord[];
}

function formatMonthLabel(yyyyMm: string): string {
  const [year, month] = yyyyMm.split('-');
  const monthName = MONTH_NAMES[month] || yyyyMm;
  return `${monthName} ${year}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseYmd(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return [y || 2026, m || 1, d || 1];
}

function formatYmd(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function subtractOneDayYmd(ymd: string): string {
  const [y, m, d] = parseYmd(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function getLastDayOfMonthYmd(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m, 0));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function getTodayLocalYmd(): string {
  const now = new Date();
  return formatYmd(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function formatShortDateEs(ymd: string, includeYear = false): string {
  const [y, m, d] = parseYmd(ymd);
  const label = `${d} ${SHORT_MONTH_NAMES[pad2(m)] || pad2(m)}`;
  return includeYear ? `${label} ${y}` : label;
}

function capitalizeWord(str: string): string {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

function formatCycleTitle(startYmd: string, endYmd: string | null): string {
  const [sy, sm] = parseYmd(startYmd);
  const startMon = capitalizeWord(SHORT_MONTH_NAMES[pad2(sm)] || pad2(sm));
  if (!endYmd) {
    return `${MONTH_NAMES[pad2(sm)] || startMon} ${sy}`;
  }
  const [ey, em] = parseYmd(endYmd);
  const endMon = capitalizeWord(SHORT_MONTH_NAMES[pad2(em)] || pad2(em));
  if (sy === ey && sm === em) {
    return `${MONTH_NAMES[pad2(sm)] || startMon} ${sy}`;
  }
  if (sy === ey) {
    return `${startMon} – ${endMon} ${sy}`;
  }
  return `${startMon} ${sy} – ${endMon} ${ey}`;
}

function detectSalaryStartDates(transactions: TransactionRecord[], trm: number): string[] {
  const candidates = transactions
    .filter((tx) => {
      if (tx.category_type !== 'INGRESO_FIJO') return false;
      const sub = (tx.sub_category_name || '').toLowerCase();
      const desc = (tx.description || '').toLowerCase();
      return (
        sub.includes('salario') ||
        sub.includes('nomina') ||
        sub.includes('nómina') ||
        desc.includes('salario') ||
        desc.includes('nomina') ||
        desc.includes('nómina')
      );
    })
    .map((tx) => {
      const raw = Number(tx.amount || 0);
      return {
        date: tx.date.slice(0, 10),
        amountCop: tx.currency === 'USD' ? raw * trm : raw,
      };
    })
    .filter((item) => item.amountCop > 0 && item.date.length === 10);

  if (candidates.length === 0) return [];
  const maxSalaryCop = Math.max(...candidates.map((c) => c.amountCop));
  const threshold = maxSalaryCop * 0.5;

  const uniqueDates = Array.from(
    new Set(candidates.filter((c) => c.amountCop >= threshold).map((c) => c.date))
  ).sort();

  return uniqueDates;
}

function getFixedCycleBounds(ymd: string, cutoffDay: number): { start: string; end: string } {
  const [y, m, d] = parseYmd(ymd);
  if (cutoffDay <= 1) {
    const ym = `${y}-${pad2(m)}`;
    return { start: `${ym}-01`, end: getLastDayOfMonthYmd(ym) };
  }
  let startY = y;
  let startM = m;
  if (d < cutoffDay) {
    startM -= 1;
    if (startM < 1) {
      startM = 12;
      startY -= 1;
    }
  }
  let endY = startY;
  let endM = startM + 1;
  if (endM > 12) {
    endM = 1;
    endY += 1;
  }
  return {
    start: formatYmd(startY, startM, cutoffDay),
    end: formatYmd(endY, endM, cutoffDay - 1),
  };
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function matchesTransactionSearch(tx: TransactionRecord, rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  const amountNum = Number(tx.amount || 0);
  const amountFixed = Number.isFinite(amountNum) ? amountNum.toFixed(2) : '';
  const amountInt = Number.isFinite(amountNum) ? String(Math.trunc(amountNum)) : '';
  const amountFormatted = Number.isFinite(amountNum) ? formatNumberCOP(amountNum) : '';
  const amountFormattedInt = Number.isFinite(amountNum)
    ? new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(Math.trunc(amountNum))
    : '';
  const destNum =
    tx.destination_amount !== null && tx.destination_amount !== undefined
      ? Number(tx.destination_amount)
      : null;
  const destStrings =
    destNum !== null && Number.isFinite(destNum)
      ? [String(destNum), destNum.toFixed(2), String(Math.trunc(destNum)), formatNumberCOP(destNum)]
      : [];

  const searchableText = normalizeSearchText(
    [
      tx.date,
      tx.description,
      tx.category_name,
      tx.sub_category_name,
      tx.account_name,
      tx.destination_account_name || '',
      tx.currency,
      formatCategoryTypeLabel(tx.category_type),
      String(tx.amount ?? ''),
      amountFixed,
      amountInt,
      amountFormatted,
      amountFormattedInt,
      ...destStrings,
    ].join(' ')
  );

  const amountDigitPool = [
    amountInt,
    amountFixed.replace('.', ''),
    ...(destNum !== null && Number.isFinite(destNum)
      ? [String(Math.trunc(destNum)), destNum.toFixed(2).replace('.', '')]
      : []),
  ];

  const tokens = trimmed.split(/\s+/);
  return tokens.every((token) => {
    const normToken = normalizeSearchText(token);
    if (searchableText.includes(normToken)) return true;

    // Permitir buscar montos con formato (ej. "$2.580.000", "384.350", "1,414.29", "1414,29")
    const strippedCurrency = normToken.replace(/^(us\$|\$)/, '');
    if (/^[\d.,]+$/.test(strippedCurrency)) {
      const asDotDecimal = strippedCurrency.replace(',', '.');
      if (amountFixed.includes(asDotDecimal) || String(tx.amount ?? '').includes(asDotDecimal)) {
        return true;
      }
      const digitsOnly = strippedCurrency.replace(/[.,]/g, '');
      if (digitsOnly.length > 0 && amountDigitPool.some((pool) => pool.includes(digitsOnly))) {
        return true;
      }
    }
    return false;
  });
}

function readStoredFlowViewMode(): FlowViewMode {
  try {
    const stored = window.localStorage.getItem('finance_flow_view_mode');
    return stored === 'paycycle' ? 'paycycle' : 'calendar';
  } catch {
    return 'calendar';
  }
}

function readStoredPayCycleCutoff(): PayCycleCutoff {
  try {
    const stored = window.localStorage.getItem('finance_pay_cycle_cutoff');
    if (!stored || stored === 'auto') return 'auto';
    const parsed = Number(stored);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 28) return parsed;
    return 'auto';
  } catch {
    return 'auto';
  }
}

function formatCategoryTypeLabel(type: string): string {
  switch (type) {
    case 'INGRESO_FIJO':
      return 'Ingreso Fijo';
    case 'INGRESO_VARIABLE':
      return 'Ingreso Variable';
    case 'GASTO':
      return 'Gasto';
    case 'AHORRO':
      return 'Ahorro';
    case 'INVERSION':
      return 'Inversión';
    case 'TRANSFERENCIA':
      return 'Transferencia';
    default:
      return type;
  }
}

export const CanvasPreview: React.FC<CanvasPreviewProps> = ({ onLogout, userId }) => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'resumen' | 'taxonomia' | 'mensual'>('resumen');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('ALL');
  const [savingsGoalPct, setSavingsGoalPct] = useState<number>(20);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedSubcategoryName, setSelectedSubcategoryName] = useState<string | null>(null);
  const [selectedFlowMonth, setSelectedFlowMonth] = useState<string | null>(null);
  const [flowTxSearchQuery, setFlowTxSearchQuery] = useState<string>('');
  const [flowTxTypeFilter, setFlowTxTypeFilter] = useState<string>('ALL');
  const [flowTxAccountFilter, setFlowTxAccountFilter] = useState<string>('ALL');
  const [flowViewMode, setFlowViewMode] = useState<FlowViewMode>(readStoredFlowViewMode);
  const [payCycleCutoff, setPayCycleCutoff] = useState<PayCycleCutoff>(readStoredPayCycleCutoff);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<TransactionRecord | null>(null);
  const [txInitialDraft, setTxInitialDraft] = useState<InitialTransactionDraft | null>(null);
  const [isPortfolioExpanded, setIsPortfolioExpanded] = useState<boolean>(true);

  // Conciliación de Cuentas (Saldo Calculado vs. Saldo Real en Banco + Saldo Inicial + Tasa de Interés E.A.)
  const [reconcilingAccountId, setReconcilingAccountId] = useState<string | null>(null);
  const [reconcileInputValue, setReconcileInputValue] = useState<string>('');
  const [reconcileInitialInputValue, setReconcileInitialInputValue] = useState<string>('');
  const [reconcileRateInputValue, setReconcileRateInputValue] = useState<string>('');
  const [reconcileSearchQuery, setReconcileSearchQuery] = useState<string>('');
  const [isSavingReconcile, setIsSavingReconcile] = useState<boolean>(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [reconcileSavedMsg, setReconcileSavedMsg] = useState<string | null>(null);
  const [payTcOriginAccountId, setPayTcOriginAccountId] = useState<string>('');
  const [isPayingTc, setIsPayingTc] = useState<boolean>(false);

  // Stock Holdings (Lotes de Acciones) state
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<PortfolioRecord | null>(null);
  const [sellingHolding, setSellingHolding] = useState<PortfolioRecord | null>(null);
  const [confirmDeleteHoldingId, setConfirmDeleteHoldingId] = useState<string | null>(null);
  const [deletingHoldingId, setDeletingHoldingId] = useState<string | null>(null);

  // Modals state
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [editingPatrimonyItem, setEditingPatrimonyItem] =
    useState<EditablePatrimonyItem | null>(null);
  const [isPeriodModalOpen, setIsPeriodModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);

  const effectiveUserId = userId || auth.currentUser?.uid || '';

  const handleSaveReconciliation = async (
    accountId: string,
    bankBalanceValue: number | null | undefined,
    annualInterestRateValue?: number,
    initialBalanceValue?: number
  ) => {
    try {
      setIsSavingReconcile(true);
      setReconcileError(null);
      setReconcileSavedMsg(null);
      const token = await auth.currentUser?.getIdToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      if (effectiveUserId) {
        headers['x-user-id'] = effectiveUserId;
      }

      const payload: Record<string, unknown> = {};
      if (bankBalanceValue !== undefined) {
        payload.reconciledBalance = bankBalanceValue;
        payload.clear = bankBalanceValue === null;
      }
      if (annualInterestRateValue !== undefined) {
        payload.annualInterestRate = annualInterestRateValue;
      }
      if (initialBalanceValue !== undefined) {
        payload.initialBalance = initialBalanceValue;
      }

      const res = await fetch(`/api/accounts/${encodeURIComponent(accountId)}/reconcile`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'No se pudo actualizar la cuenta.');
      }

      if (bankBalanceValue === null) {
        setReconcileInputValue('');
        setReconcileSavedMsg('Validación manual limpiada.');
      } else if (bankBalanceValue !== undefined) {
        setReconcileInputValue(String(bankBalanceValue));
        setReconcileSavedMsg('Saldo de banco guardado.');
      } else if (initialBalanceValue !== undefined) {
        setReconcileInitialInputValue(String(initialBalanceValue));
        setReconcileSavedMsg('Saldo inicial actualizado y saldo de la cuenta recalculado.');
      } else if (annualInterestRateValue !== undefined) {
        setReconcileRateInputValue(String(annualInterestRateValue));
        setReconcileSavedMsg('Tasa de interés anual (E.A.) actualizada.');
      }

      await queryClient.invalidateQueries({ queryKey: ['canvas-dashboard'] });
    } catch (err) {
      setReconcileError(
        err instanceof Error ? err.message : 'Error inesperado al actualizar la cuenta.'
      );
    } finally {
      setIsSavingReconcile(false);
    }
  };

  const handleDeleteHolding = async (holdingId: string) => {
    try {
      setDeletingHoldingId(holdingId);
      setDeleteError(null);
      const token = await auth.currentUser?.getIdToken();
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      if (effectiveUserId) {
        headers['x-user-id'] = effectiveUserId;
      }

      const res = await fetch(`/api/investments/${encodeURIComponent(holdingId)}`, {
        method: 'DELETE',
        headers,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'No se pudo eliminar el lote de acciones.');
      }

      setConfirmDeleteHoldingId(null);
      await queryClient.invalidateQueries({ queryKey: ['canvas-dashboard'] });
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Error inesperado al eliminar el lote de acciones.'
      );
    } finally {
      setDeletingHoldingId(null);
    }
  };

  const handlePayCreditCardToZero = async (
    tcAccount: AccountRecord,
    originAccountId: string,
    exchangeRateTrm: number
  ) => {
    const currentBal = Number(tcAccount.current_balance || 0);
    const debtAmount = Number(Math.abs(currentBal).toFixed(2));
    if (debtAmount <= 0) {
      setReconcileError('La tarjeta de crédito ya se encuentra en $0.');
      return;
    }
    if (!originAccountId || originAccountId === tcAccount.id) {
      setReconcileError('Selecciona una cuenta de origen válida para realizar el pago.');
      return;
    }

    const originAcc = (data?.accounts || []).find((a) => a.id === originAccountId);
    if (!originAcc) {
      setReconcileError('No se encontró la cuenta de origen seleccionada.');
      return;
    }

    try {
      setIsPayingTc(true);
      setReconcileError(null);
      setReconcileSavedMsg(null);

      const token = await auth.currentUser?.getIdToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      if (effectiveUserId) {
        headers['x-user-id'] = effectiveUserId;
      }

      const isCrossCurrency = originAcc.currency !== tcAccount.currency;
      let txAmount = debtAmount;
      let txDestAmount: number | undefined = undefined;

      if (isCrossCurrency) {
        const safeTrm = exchangeRateTrm > 0 ? exchangeRateTrm : 3303.16;
        if (originAcc.currency === 'COP' && tcAccount.currency === 'USD') {
          txAmount = Number((debtAmount * safeTrm).toFixed(2));
          txDestAmount = debtAmount;
        } else if (originAcc.currency === 'USD' && tcAccount.currency === 'COP') {
          txAmount = Number((debtAmount / safeTrm).toFixed(2));
          txDestAmount = debtAmount;
        }
      }

      const payload: Record<string, unknown> = {
        accountId: originAcc.id,
        destinationAccountId: tcAccount.id,
        date: new Date().toISOString().split('T')[0],
        amount: txAmount,
        ...(txDestAmount !== undefined ? { destinationAmount: txDestAmount } : {}),
        currency: originAcc.currency === 'USD' ? 'USD' : 'COP',
        categoryType: 'TRANSFERENCIA',
        categoryName: 'Transferencia',
        subCategoryName: 'Pago Tarjeta de Crédito',
        description: `Pago total ${tcAccount.name} desde ${originAcc.name}`,
        isRecurring: false,
      };

      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'No se pudo registrar el pago de la tarjeta de crédito.');
      }

      if (
        tcAccount.reconciled_balance !== null &&
        tcAccount.reconciled_balance !== undefined &&
        tcAccount.reconciled_balance !== ''
      ) {
        await fetch(`/api/accounts/${encodeURIComponent(tcAccount.id)}/reconcile`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ reconciledBalance: 0, clear: false }),
        }).catch(() => undefined);
        setReconcileInputValue('0');
      }

      setReconcileSavedMsg(
        `Pago total registrado desde ${originAcc.name}. ${tcAccount.name} quedó en $0.`
      );
      await queryClient.invalidateQueries({ queryKey: ['canvas-dashboard'] });
    } catch (err) {
      setReconcileError(
        err instanceof Error
          ? err.message
          : 'Error inesperado al pagar la tarjeta de crédito.'
      );
    } finally {
      setIsPayingTc(false);
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    try {
      setDeletingTxId(txId);
      setDeleteError(null);
      const token = await auth.currentUser?.getIdToken();
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      if (effectiveUserId) {
        headers['x-user-id'] = effectiveUserId;
      }

      const res = await fetch(`/api/transactions/${encodeURIComponent(txId)}`, {
        method: 'DELETE',
        headers,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'No se pudo eliminar la transacción.');
      }

      setConfirmDeleteTxId(null);
      await queryClient.invalidateQueries({ queryKey: ['canvas-dashboard'] });
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Error inesperado al eliminar la transacción.'
      );
    } finally {
      setDeletingTxId(null);
    }
  };

  const { data, isLoading, error } = useQuery<CanvasDashboardResponse>({
    queryKey: ['canvas-dashboard', effectiveUserId, selectedPeriod],
    queryFn: async () => {
      const token = await auth.currentUser?.getIdToken();
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      if (effectiveUserId) {
        headers['x-user-id'] = effectiveUserId;
      }

      const querySuffix =
        selectedPeriod && selectedPeriod !== 'ALL'
          ? `?month=${encodeURIComponent(selectedPeriod)}`
          : '';
      const res = await fetch(`/api/canvas-dashboard${querySuffix}`, { headers });
      if (!res.ok) {
        throw new Error('No se pudieron cargar los datos financieros desde Neon PostgreSQL.');
      }
      return res.json();
    },
  });

  const trm = Number(data?.settings?.exchange_rate_cop_usd || 3303.16);
  const mainCurrency = data?.settings?.main_currency || 'COP';
  const accounts = data?.accounts || [];
  const categories = data?.categories || [];
  const monthlyRows = data?.monthlyCanvas || [];
  const portfolio = data?.portfolio || [];
  const taxonomyRows = data?.taxonomy || [];
  const allTransactions = data?.transactions || [];
  const assetsList = data?.assets || [];
  const liabilitiesList = data?.liabilities || [];

  const editableAssets: EditablePatrimonyItem[] = assetsList.map((a) => ({
    id: a.id,
    tipoClasificacion: 'activo_fijo_inversion',
    name: a.name,
    type: a.type,
    currency: a.currency === 'USD' ? 'USD' : 'COP',
    amount: Number(a.estimated_value || 0),
  }));

  const editableLiabilities: EditablePatrimonyItem[] = liabilitiesList.map((l) => ({
    id: l.id,
    tipoClasificacion: 'pasivo_deuda',
    name: l.name,
    type: l.type,
    currency: l.currency === 'USD' ? 'USD' : 'COP',
    amount: Number(l.current_balance || 0),
    originalAmount: Number(l.original_amount || 0),
    interestRate: Number(l.interest_rate || 0),
  }));

  const periodLabel =
    selectedPeriod === 'ALL' ? 'Todo el Año (2026)' : formatMonthLabel(selectedPeriod);

  const filteredMonthlyRows =
    selectedPeriod === 'ALL'
      ? monthlyRows
      : monthlyRows.filter((row) => row.month === selectedPeriod);

  // 1. Cuentas de liquidez inmediata en COP vs Tarjetas de Crédito vs USD / Ahorro / Inversión
  const isCreditCardType = (type: string) =>
    ['tarjeta de crédito', 'tarjeta de credito'].includes(type.toLowerCase());
  const isSavingsAccount = (acc: AccountRecord) =>
    acc.type.toLowerCase() === 'ahorro';

  const creditCardAccounts = accounts.filter((acc) => isCreditCardType(acc.type));
  const copLiquidAccounts = accounts.filter(
    (acc) =>
      acc.currency === 'COP' &&
      !['ahorro', 'inversión', 'inversion', 'broker'].includes(acc.type.toLowerCase()) &&
      !isCreditCardType(acc.type)
  );
  const copSavingsAccounts = accounts.filter(
    (acc) => acc.currency === 'COP' && acc.type.toLowerCase() === 'ahorro'
  );
  const copInvestmentAccounts = accounts.filter(
    (acc) =>
      acc.currency === 'COP' &&
      ['inversión', 'inversion', 'broker'].includes(acc.type.toLowerCase())
  );
  const usdAccounts = accounts.filter(
    (acc) => acc.currency === 'USD' && !isCreditCardType(acc.type)
  );
  const usdLiquidAccounts = usdAccounts.filter(
    (acc) =>
      !['ahorro', 'inversión', 'inversion', 'broker'].includes(acc.type.toLowerCase())
  );
  const usdSavingsAccounts = usdAccounts.filter(
    (acc) => acc.type.toLowerCase() === 'ahorro'
  );
  const usdDisplayAccounts = usdAccounts.filter(
    (acc) => acc.type.toLowerCase() !== 'broker' || Number(acc.current_balance || 0) !== 0
  );

  const totalImmediateLiquidityCop = copLiquidAccounts.reduce(
    (sum, acc) => sum + Number(acc.current_balance || 0),
    0
  );
  const totalImmediateLiquidityUsd = usdLiquidAccounts.reduce(
    (sum, acc) => sum + Number(acc.current_balance || 0),
    0
  );
  const totalImmediateLiquidityConsolidatedCop =
    totalImmediateLiquidityCop + totalImmediateLiquidityUsd * trm;

  // Desglose de Gastos por Moneda (COP vs USD) en el período seleccionado
  const periodTransactions =
    selectedPeriod === 'ALL'
      ? allTransactions
      : allTransactions.filter((tx) => tx.month === selectedPeriod);
  const periodExpenseTx = periodTransactions.filter((tx) => tx.category_type === 'GASTO');
  const expensesCopTx = periodExpenseTx.filter((tx) => tx.currency !== 'USD');
  const expensesUsdTx = periodExpenseTx.filter((tx) => tx.currency === 'USD');

  const totalExpensesCopOnly = expensesCopTx.reduce(
    (sum, tx) => sum + Number(tx.amount || 0),
    0
  );
  const totalExpensesUsdOnly = expensesUsdTx.reduce(
    (sum, tx) => sum + Number(tx.amount || 0),
    0
  );
  const totalExpensesUsdInCop = totalExpensesUsdOnly * trm;

  // 2. Consolidado de Flujo Mensual / Anual (v_monthly_canvas filtrado por selectedPeriod)
  const totalIncomeYear = filteredMonthlyRows.reduce(
    (sum, row) => sum + Number(row.total_income || 0),
    0
  );
  const totalExpensesYear =
    totalExpensesCopOnly + totalExpensesUsdInCop > 0
      ? totalExpensesCopOnly + totalExpensesUsdInCop
      : filteredMonthlyRows.reduce((sum, row) => sum + Number(row.total_expenses || 0), 0);
  const totalSavingsTransferred = filteredMonthlyRows.reduce(
    (sum, row) => sum + Number(row.total_savings || 0),
    0
  );
  const totalInvestmentsTransferred = filteredMonthlyRows.reduce(
    (sum, row) => sum + Number(row.total_investments || 0),
    0
  );
  const netBalanceYear = totalIncomeYear - totalExpensesYear;
  const savingsRateYear =
    totalIncomeYear > 0 ? Number(((netBalanceYear / totalIncomeYear) * 100).toFixed(1)) : 0;

  // 3. Estructura Multidivisa (COP / USD)
  const totalSavingsCop = copSavingsAccounts.reduce(
    (sum, acc) => sum + Number(acc.current_balance || 0),
    0
  );
  const totalInvestmentCop = copInvestmentAccounts.reduce(
    (sum, acc) => sum + Number(acc.current_balance || 0),
    0
  );

  const totalUsdAccountsBalance = usdAccounts.reduce(
    (sum, acc) => sum + Number(acc.current_balance || 0),
    0
  );
  const brokerAccount = accounts.find((acc) => acc.type.toLowerCase() === 'broker');
  const totalBrokerCashUsd = Number(brokerAccount?.current_balance || 0);
  const totalPortfolioUsd = portfolio.reduce(
    (sum, item) => sum + Number(item.current_market_value || 0),
    0
  );
  const totalPortfolioCostUsd = portfolio.reduce(
    (sum, item) => sum + Number(item.total_cost_basis || 0),
    0
  );
  const totalPortfolioPnlUsd = totalPortfolioUsd - totalPortfolioCostUsd;
  const totalPortfolioPnlPct =
    totalPortfolioCostUsd > 0
      ? Number(((totalPortfolioPnlUsd / totalPortfolioCostUsd) * 100).toFixed(2))
      : 0;
  const totalSavingsUsd = usdAccounts
    .filter((acc) => acc.type.toLowerCase() === 'ahorro')
    .reduce((sum, acc) => sum + Number(acc.current_balance || 0), 0);

  const totalConsolidatedSavingsCop =
    totalImmediateLiquidityCop +
    totalSavingsCop +
    totalInvestmentCop +
    (totalUsdAccountsBalance + totalPortfolioUsd) * trm;

  // 4. Patrimonio Neto (v_net_worth)
  const liquidAssets = Number(data?.netWorth?.liquid_assets || 0);
  const fixedAssets = Number(data?.netWorth?.fixed_assets || 0);
  const totalAssets = Number(data?.netWorth?.total_assets || 0);
  const totalLiabilities = Number(data?.netWorth?.total_liabilities || 0);
  const netWorth = Number(data?.netWorth?.net_worth || 0);

  const liquidAssetsPct = totalAssets > 0 ? ((liquidAssets / totalAssets) * 100).toFixed(1) : '0.0';
  const fixedAssetsPct = totalAssets > 0 ? ((fixedAssets / totalAssets) * 100).toFixed(1) : '0.0';
  const leveragePct =
    totalAssets > 0 ? Number(((totalLiabilities / totalAssets) * 100).toFixed(1)) : 0;
  const solvencyPct = totalAssets > 0 ? Number(((netWorth / totalAssets) * 100).toFixed(1)) : 0;

  // 5. Taxonomía de Categorías desde DB
  const expenseTaxonomy = taxonomyRows.filter((row) => row.category_type === 'GASTO');
  const displayedTaxonomy = expenseTaxonomy.length > 0 ? expenseTaxonomy : taxonomyRows;
  const totalTaxonomyAmount = displayedTaxonomy.reduce(
    (sum, row) => sum + Number(row.amount || 0),
    0
  );
  const totalSubcategoriesCount = taxonomyRows.reduce(
    (sum, row) => sum + Number(row.subcategories_count || 0),
    0
  );

  const spendingCategories = displayedTaxonomy.map((row, index) => {
    const amount = Number(row.amount || 0);
    const percentage =
      totalTaxonomyAmount > 0 ? Number(((amount / totalTaxonomyAmount) * 100).toFixed(1)) : 0;
    const color = CATEGORY_COLORS[index % CATEGORY_COLORS.length];
    const subcategories = (row.subcategories || []).map((sub) => {
      const subAmount = Number(sub.amount || 0);
      const subPercentage =
        amount > 0 ? Number(((subAmount / amount) * 100).toFixed(1)) : 0;
      return {
        name: sub.name,
        amount: subAmount,
        transactionsCount: Number(sub.transactions_count || 0),
        percentage: subPercentage,
      };
    });

    return {
      id: `${row.category_type}-${row.category_name}`,
      name: row.category_name,
      type: row.category_type,
      subcategoriesCount: row.subcategories_count,
      amount,
      percentage,
      color,
      subcategories,
    };
  });

  const selectedCategory =
    spendingCategories.find((cat) => cat.id === selectedCategoryId) || null;
  const selectedSubcategory =
    selectedCategory?.subcategories.find((sub) => sub.name === selectedSubcategoryName) || null;

  const subcategoryTransactions =
    selectedCategory && selectedSubcategory
      ? allTransactions.filter(
          (tx) =>
            tx.category_name === selectedCategory.name &&
            tx.category_type === selectedCategory.type &&
            tx.sub_category_name === selectedSubcategory.name &&
            (selectedPeriod === 'ALL' || tx.month === selectedPeriod)
        )
      : [];

  // 6. Flujo Mensual / Ciclo de Pago con Balance Acumulado y Remanente Libre
  const handleFlowViewModeChange = (mode: FlowViewMode) => {
    setFlowViewMode(mode);
    setSelectedFlowMonth(null);
    setConfirmDeleteTxId(null);
    setDeleteError(null);
    try {
      window.localStorage.setItem('finance_flow_view_mode', mode);
    } catch {
      // Ignorar si localStorage no está disponible
    }
  };

  const handlePayCycleCutoffChange = (value: string) => {
    const next: PayCycleCutoff =
      value === 'auto' ? 'auto' : Math.min(28, Math.max(1, Number(value) || 20));
    setPayCycleCutoff(next);
    setSelectedFlowMonth(null);
    setConfirmDeleteTxId(null);
    setDeleteError(null);
    try {
      window.localStorage.setItem('finance_pay_cycle_cutoff', String(next));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  };

  const savingsAccountIds = new Set(
    accounts.filter((acc) => acc.type.toLowerCase() === 'ahorro').map((acc) => acc.id)
  );
  const toCop = (tx: TransactionRecord): number => {
    const amt = Number(tx.amount || 0);
    return tx.currency === 'USD' ? Number((amt * trm).toFixed(2)) : amt;
  };
  const todayYmd = getTodayLocalYmd();
  const todayYm = todayYmd.slice(0, 7);
  const detectedSalaryDates = detectSalaryStartDates(allTransactions, trm);
  const isUsingAutoSalaryCycles = payCycleCutoff === 'auto' && detectedSalaryDates.length > 0;
  const effectiveFixedCutoffDay = typeof payCycleCutoff === 'number' ? payCycleCutoff : 20;

  let runningAccumulated = 0;
  const monthlyCashFlow: CashFlowRow[] = (() => {
    if (flowViewMode === 'calendar') {
      return monthlyRows.map((row) => {
        const monthTxs = allTransactions.filter((tx) => tx.month === row.month);
        const ingresos = Number(row.total_income || 0);
        const gastos = Number(row.total_expenses || 0);
        const balanceMes = Number((ingresos - gastos).toFixed(2));
        runningAccumulated = Number((runningAccumulated + balanceMes).toFixed(2));
        const tasaAhorro = ingresos > 0 ? Number(((balanceMes / ingresos) * 100).toFixed(1)) : 0;
        const ahorroMes = Number(
          (Number(row.total_savings || 0) + Number(row.total_investments || 0)).toFixed(2)
        );
        const directToSavings = Number(
          monthTxs
            .filter(
              (tx) =>
                (tx.category_type === 'INGRESO_FIJO' || tx.category_type === 'INGRESO_VARIABLE') &&
                savingsAccountIds.has(tx.account_id)
            )
            .reduce((sum, tx) => sum + toCop(tx), 0)
            .toFixed(2)
        );
        const remanenteLibre = Number((balanceMes - ahorroMes).toFixed(2));
        const isCurrent = row.month === todayYm;
        const endYmd = isCurrent ? todayYmd : getLastDayOfMonthYmd(row.month);
        const rangeLabel = `${formatShortDateEs(`${row.month}-01`)} – ${
          isCurrent ? 'hoy' : formatShortDateEs(endYmd)
        }`;

        return {
          rawMonth: row.month,
          month: formatMonthLabel(row.month),
          rangeLabel,
          isCurrent,
          isPartial: false,
          ingresos,
          gastos,
          balanceMes,
          tasaAhorro,
          balanceAcumulado: runningAccumulated,
          ahorroMes,
          directToSavings,
          remanenteLibre,
          transactions: monthTxs,
        };
      });
    }

    // Modo Ciclo de Pago (auto por fecha de Salario o día fijo 1–28)
    interface RawCycleBucket {
      key: string;
      title: string;
      rangeLabel: string;
      startYmd: string;
      isCurrent: boolean;
      isPartial: boolean;
      transactions: TransactionRecord[];
    }

    const buckets: RawCycleBucket[] = [];

    if (isUsingAutoSalaryCycles) {
      const firstSalary = detectedSalaryDates[0];
      const preTxs = allTransactions.filter((tx) => tx.date.slice(0, 10) < firstSalary);
      if (preTxs.length > 0) {
        const earliestDate = preTxs.reduce(
          (min, tx) => (tx.date.slice(0, 10) < min ? tx.date.slice(0, 10) : min),
          preTxs[0].date.slice(0, 10)
        );
        const preEnd = subtractOneDayYmd(firstSalary);
        buckets.push({
          key: `pre..${preEnd}`,
          title: 'Previo a nómina',
          rangeLabel: `${formatShortDateEs(earliestDate)} – ${formatShortDateEs(preEnd)}`,
          startYmd: earliestDate,
          isCurrent: false,
          isPartial: true,
          transactions: preTxs,
        });
      }

      detectedSalaryDates.forEach((startYmd, idx) => {
        const nextSalary = detectedSalaryDates[idx + 1] || null;
        const endYmd = nextSalary ? subtractOneDayYmd(nextSalary) : null;
        const cycleTxs = allTransactions.filter((tx) => {
          const d = tx.date.slice(0, 10);
          return d >= startYmd && (!nextSalary || d < nextSalary);
        });
        const isCurrent = !nextSalary;
        buckets.push({
          key: `${startYmd}..${endYmd || 'open'}`,
          title: formatCycleTitle(startYmd, endYmd),
          rangeLabel: `${formatShortDateEs(startYmd)} – ${
            endYmd ? formatShortDateEs(endYmd) : 'hoy'
          }`,
          startYmd,
          isCurrent,
          isPartial: false,
          transactions: cycleTxs,
        });
      });
    } else {
      const bucketMap = new Map<string, RawCycleBucket>();
      allTransactions.forEach((tx) => {
        const ymd = tx.date.slice(0, 10);
        const { start, end } = getFixedCycleBounds(ymd, effectiveFixedCutoffDay);
        const key = `${start}..${end}`;
        let existing = bucketMap.get(key);
        if (!existing) {
          const isCurrent = todayYmd >= start && todayYmd <= end;
          existing = {
            key,
            title: formatCycleTitle(start, end),
            rangeLabel: `${formatShortDateEs(start)} – ${
              isCurrent ? 'hoy' : formatShortDateEs(end)
            }`,
            startYmd: start,
            isCurrent,
            isPartial: false,
            transactions: [],
          };
          bucketMap.set(key, existing);
        }
        existing.transactions.push(tx);
      });
      buckets.push(...Array.from(bucketMap.values()).sort((a, b) => a.startYmd.localeCompare(b.startYmd)));
    }

    return buckets.map((bucket) => {
      let ingresos = 0;
      let gastos = 0;
      let ahorroMes = 0;
      let directToSavings = 0;

      bucket.transactions.forEach((tx) => {
        const amtCop = toCop(tx);
        if (tx.category_type === 'INGRESO_FIJO' || tx.category_type === 'INGRESO_VARIABLE') {
          ingresos += amtCop;
          if (savingsAccountIds.has(tx.account_id)) {
            directToSavings += amtCop;
          }
        } else if (tx.category_type === 'GASTO') {
          gastos += amtCop;
        } else if (tx.category_type === 'AHORRO' || tx.category_type === 'INVERSION') {
          ahorroMes += amtCop;
        }
      });

      ingresos = Number(ingresos.toFixed(2));
      gastos = Number(gastos.toFixed(2));
      ahorroMes = Number(ahorroMes.toFixed(2));
      directToSavings = Number(directToSavings.toFixed(2));
      const balanceMes = Number((ingresos - gastos).toFixed(2));
      runningAccumulated = Number((runningAccumulated + balanceMes).toFixed(2));
      const tasaAhorro = ingresos > 0 ? Number(((balanceMes / ingresos) * 100).toFixed(1)) : 0;
      const remanenteLibre = Number((balanceMes - ahorroMes).toFixed(2));

      return {
        rawMonth: bucket.key,
        month: bucket.title,
        rangeLabel: bucket.rangeLabel,
        isCurrent: bucket.isCurrent,
        isPartial: bucket.isPartial,
        ingresos,
        gastos,
        balanceMes,
        tasaAhorro,
        balanceAcumulado: runningAccumulated,
        ahorroMes,
        directToSavings,
        remanenteLibre,
        transactions: bucket.transactions,
      };
    });
  })();

  const cashFlowTotals = monthlyCashFlow.reduce(
    (acc, row) => ({
      ingresos: Number((acc.ingresos + row.ingresos).toFixed(2)),
      gastos: Number((acc.gastos + row.gastos).toFixed(2)),
      balanceMes: Number((acc.balanceMes + row.balanceMes).toFixed(2)),
      ahorroMes: Number((acc.ahorroMes + row.ahorroMes).toFixed(2)),
      directToSavings: Number((acc.directToSavings + row.directToSavings).toFixed(2)),
      remanenteLibre: Number((acc.remanenteLibre + row.remanenteLibre).toFixed(2)),
    }),
    { ingresos: 0, gastos: 0, balanceMes: 0, ahorroMes: 0, directToSavings: 0, remanenteLibre: 0 }
  );
  const cashFlowTotalSavingsRate =
    cashFlowTotals.ingresos > 0
      ? Number(((cashFlowTotals.balanceMes / cashFlowTotals.ingresos) * 100).toFixed(1))
      : 0;

  const selectedMonthFlowSummary =
    monthlyCashFlow.find((m) => m.rawMonth === selectedFlowMonth) || null;
  const selectedMonthTransactions = selectedMonthFlowSummary
    ? selectedMonthFlowSummary.transactions
    : [];

  const selectedMonthAccountOptions = Array.from(
    new Set(
      selectedMonthTransactions
        .flatMap((tx) => [tx.account_name, tx.destination_account_name || ''])
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, 'es'));

  const hasActiveFlowTxFilter =
    flowTxSearchQuery.trim() !== '' ||
    flowTxTypeFilter !== 'ALL' ||
    flowTxAccountFilter !== 'ALL';

  const filteredSelectedMonthTransactions = selectedMonthTransactions.filter((tx) => {
    if (flowTxTypeFilter !== 'ALL') {
      if (flowTxTypeFilter === 'INGRESO') {
        if (tx.category_type !== 'INGRESO_FIJO' && tx.category_type !== 'INGRESO_VARIABLE') {
          return false;
        }
      } else if (flowTxTypeFilter === 'AHORRO_INVERSION') {
        if (tx.category_type !== 'AHORRO' && tx.category_type !== 'INVERSION') {
          return false;
        }
      } else if (tx.category_type !== flowTxTypeFilter) {
        return false;
      }
    }
    if (flowTxAccountFilter !== 'ALL') {
      if (
        tx.account_name !== flowTxAccountFilter &&
        tx.destination_account_name !== flowTxAccountFilter
      ) {
        return false;
      }
    }
    return matchesTransactionSearch(tx, flowTxSearchQuery);
  });

  const filteredFlowTxTotalCop = filteredSelectedMonthTransactions.reduce(
    (sum, tx) => sum + toCop(tx),
    0
  );

  const resetFlowTxFilters = () => {
    setFlowTxSearchQuery('');
    setFlowTxTypeFilter('ALL');
    setFlowTxAccountFilter('ALL');
  };

  const uniquePortfolioTickers = Array.from(new Set(portfolio.map((p) => p.ticker)));
  const portfolioTickersLabel =
    uniquePortfolioTickers.length > 0 ? uniquePortfolioTickers.join(', ') : 'Sin posiciones';
  const usdAccountNamesLabel =
    usdAccounts.length > 0 ? usdAccounts.map((a) => a.name).join(', ') : 'Sin cuentas USD';

  const discrepantAccounts = accounts.filter((acc) => getAccountReconciliation(acc).isDiscrepant);

  const openAccountReconciliation = (accountId: string) => {
    const acc = accounts.find((a) => a.id === accountId) || accounts[0];
    if (!acc) return;
    setReconcilingAccountId(acc.id);
    const hasReconciled =
      acc.reconciled_balance !== null &&
      acc.reconciled_balance !== undefined &&
      acc.reconciled_balance !== '';
    setReconcileInputValue(hasReconciled ? String(Number(acc.reconciled_balance)) : '');
    setReconcileInitialInputValue(String(Number(acc.initial_balance || 0)));
    setReconcileRateInputValue(String(Number(acc.annual_interest_rate || 0)));
    const defaultOrigin =
      accounts.find(
        (a) =>
          a.id !== acc.id &&
          !isCreditCardType(a.type) &&
          a.currency === acc.currency &&
          !isSavingsAccount(a)
      ) ||
      accounts.find((a) => a.id !== acc.id && !isCreditCardType(a.type)) ||
      accounts.find((a) => a.id !== acc.id);
    if (defaultOrigin) {
      setPayTcOriginAccountId(defaultOrigin.id);
    }
    setReconcileError(null);
    setReconcileSavedMsg(null);
    setReconcileSearchQuery('');
    setConfirmDeleteTxId(null);
  };

  const reconcilingAccount = accounts.find((a) => a.id === reconcilingAccountId) || null;
  const reconcilingAccountTxAll = reconcilingAccount
    ? allTransactions.filter(
        (tx) =>
          tx.account_id === reconcilingAccount.id ||
          tx.destination_account_id === reconcilingAccount.id
      )
    : [];
  const normalizedSearch = reconcileSearchQuery.trim().toLowerCase();
  const reconcilingAccountTransactions = normalizedSearch
    ? reconcilingAccountTxAll.filter(
        (tx) =>
          tx.description.toLowerCase().includes(normalizedSearch) ||
          tx.category_name.toLowerCase().includes(normalizedSearch) ||
          tx.sub_category_name.toLowerCase().includes(normalizedSearch) ||
          tx.date.includes(normalizedSearch) ||
          String(tx.amount).includes(normalizedSearch)
      )
    : reconcilingAccountTxAll;

  return (
    <div className={styles.page}>
      {/* Modales Interactivos */}
      <TransactionFormModal
        isOpen={isTxModalOpen}
        onClose={() => {
          setIsTxModalOpen(false);
          setEditingTransaction(null);
          setTxInitialDraft(null);
        }}
        accounts={accounts}
        categories={categories}
        trm={trm}
        editingTransaction={editingTransaction}
        initialDraft={txInitialDraft}
      />
      <AccountFormModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
      />
      <AssetLiabilityFormModal
        isOpen={isAssetModalOpen}
        onClose={() => {
          setIsAssetModalOpen(false);
          setEditingPatrimonyItem(null);
        }}
        editingItem={editingPatrimonyItem}
        existingAssets={editableAssets}
        existingLiabilities={editableLiabilities}
      />
      <StockHoldingFormModal
        isOpen={isStockModalOpen}
        onClose={() => {
          setIsStockModalOpen(false);
          setEditingHolding(null);
        }}
        editingHolding={editingHolding}
        accounts={accounts}
      />
      <SellStockHoldingModal
        isOpen={Boolean(sellingHolding)}
        onClose={() => setSellingHolding(null)}
        holding={sellingHolding}
        accounts={accounts}
      />
      <PeriodConfigFormModal
        isOpen={isPeriodModalOpen}
        onClose={() => setIsPeriodModalOpen(false)}
        initialTrm={trm}
        initialPeriod={selectedPeriod}
        initialSavingsGoal={savingsGoalPct}
        availableMonths={monthlyRows.map((row) => row.month)}
        onSubmitSuccess={(payload) => {
          setSelectedPeriod(payload.periodoMesAno || 'ALL');
          if (Number.isFinite(payload.tasaAhorroMetaPorcentaje)) {
            setSavingsGoalPct(payload.tasaAhorroMetaPorcentaje);
          }
        }}
      />
      <AIAssistantModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        onOpenTransactionDraft={(draft) => {
          setIsAiModalOpen(false);
          setEditingTransaction(null);
          setTxInitialDraft(draft);
          setIsTxModalOpen(true);
        }}
      />
      <CategoriesManagerModal
        isOpen={isCategoriesModalOpen}
        onClose={() => setIsCategoriesModalOpen(false)}
        categories={categories}
      />

      {/* Modal de Detalle y Conciliación Bancaria (Saldo Calculado vs. Saldo Real en Banco) */}
      {reconcilingAccount && (() => {
        const fmtAcc =
          reconcilingAccount.currency === 'USD' ? formatCurrencyUSD : formatCurrencyCOP;
        const calcBal = Number(reconcilingAccount.current_balance || 0);
        const initBal = Number(reconcilingAccount.initial_balance || 0);
        const savedInfo = getAccountReconciliation(reconcilingAccount, accounts);
        const netTxEffect = Number(
          (calcBal - initBal - savedInfo.accumulatedInterest).toFixed(2)
        );
        const parsedInput =
          reconcileInputValue.trim() !== '' ? Number(reconcileInputValue) : null;
        const effectiveBankVal =
          parsedInput !== null && Number.isFinite(parsedInput)
            ? parsedInput
            : savedInfo.bankBalance;
        const liveDiff =
          effectiveBankVal !== null && Number.isFinite(effectiveBankVal)
            ? Number((effectiveBankVal - calcBal).toFixed(2))
            : null;
        const liveIsDiscrepant = liveDiff !== null && Math.abs(liveDiff) >= 0.01;
        const liveIsMatched = liveDiff !== null && Math.abs(liveDiff) < 0.01;
        const isTcAccount = isCreditCardType(reconcilingAccount.type);
        const tcDebtAmount = Number(Math.abs(calcBal).toFixed(2));
        const paymentOriginCandidates = accounts.filter(
          (a) => a.id !== reconcilingAccount.id && !isCreditCardType(a.type)
        );
        const effectivePayOriginId = paymentOriginCandidates.some(
          (a) => a.id === payTcOriginAccountId
        )
          ? payTcOriginAccountId
          : paymentOriginCandidates[0]?.id || '';

        return (
          <div className={styles.reconcileOverlay}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reconcile-modal-title"
              className={styles.reconcileModalCard}
            >
              <div className={styles.reconcileModalHeader}>
                <div>
                  <h2 id="reconcile-modal-title" className={styles.taxonomyTitle}>
                    Conciliación y Detalle de Cuenta · {reconcilingAccount.name} (
                    {reconcilingAccount.type} · {reconcilingAccount.currency})
                  </h2>
                  <p className={styles.taxonomySubtitle}>
                    Compara el saldo calculado por tus movimientos e interés compuesto contra el
                    saldo real que ves hoy en tu banco o billetera.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReconcilingAccountId(null)}
                  className={styles.cancelDeleteBtn}
                  aria-label="Cerrar conciliación"
                >
                  <X className={styles.btnIcon} />
                </button>
              </div>

              {/* Selector rápido entre todas las cuentas activas */}
              <div className={styles.reconcileAccountTabs}>
                {accounts.map((acc) => {
                  const status = getAccountReconciliation(acc);
                  const isCurrent = acc.id === reconcilingAccount.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => openAccountReconciliation(acc.id)}
                      className={`${styles.reconcileAccountPill} ${
                        isCurrent ? styles.reconcileAccountPillActive : ''
                      } ${
                        !isCurrent && status.isDiscrepant
                          ? styles.reconcileAccountPillDiscrepant
                          : ''
                      }`}
                    >
                      <span>{acc.name}</span>
                      {status.annualRate > 0 && (
                        <span style={{ opacity: 0.75, fontSize: '10px' }}>
                          {status.annualRate}% E.A.
                        </span>
                      )}
                      {status.isDiscrepant && <span>⚠️</span>}
                      {status.isMatched && <span>✓</span>}
                    </button>
                  );
                })}
              </div>

              {reconcileError && (
                <div className={styles.errorCard}>
                  <span>{reconcileError}</span>
                </div>
              )}

              {/* CTA de Pago Total para Tarjetas de Crédito */}
              {isTcAccount && (
                <div className={styles.tcPaymentBanner}>
                  <div>
                    <div className={styles.taxonomyTitle} style={{ fontSize: '14px' }}>
                      💳 Pago de Tarjeta de Crédito ·{' '}
                      {calcBal < 0 ? (
                        <span className={styles.monoRose}>
                          Deuda actual: {fmtAcc(tcDebtAmount)}
                        </span>
                      ) : (
                        <span className={styles.monoEmerald}>Al día ($0 deuda)</span>
                      )}
                    </div>
                    <p className={styles.taxonomySubtitle} style={{ marginTop: '2px' }}>
                      Selecciona la cuenta desde la que deseas pagar para transferir el saldo y
                      dejar {reconcilingAccount.name} en 0.
                    </p>
                    {reconcileSavedMsg && (
                      <div
                        className={styles.monoEmerald}
                        style={{ fontSize: '12px', marginTop: '4px', fontWeight: 600 }}
                      >
                        ✓ {reconcileSavedMsg}
                      </div>
                    )}
                  </div>

                  <div className={styles.tcPaymentControls}>
                    <label
                      htmlFor="tc-pay-origin-select"
                      className={styles.cardHintSlate}
                      style={{ margin: 0, fontWeight: 600 }}
                    >
                      Pagar desde:
                    </label>
                    <select
                      id="tc-pay-origin-select"
                      value={effectivePayOriginId}
                      onChange={(e) => setPayTcOriginAccountId(e.target.value)}
                      className={styles.tcPaymentSelect}
                    >
                      {paymentOriginCandidates.map((acc) => {
                        const fmtOrigin =
                          acc.currency === 'USD' ? formatCurrencyUSD : formatCurrencyCOP;
                        return (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({acc.currency}) · Disp:{' '}
                            {fmtOrigin(Number(acc.current_balance || 0))}
                          </option>
                        );
                      })}
                    </select>

                    <button
                      type="button"
                      disabled={isPayingTc || calcBal >= 0 || !effectivePayOriginId}
                      onClick={() =>
                        handlePayCreditCardToZero(
                          reconcilingAccount,
                          effectivePayOriginId,
                          trm
                        )
                      }
                      className={styles.reconcileSaveBtn}
                    >
                      {isPayingTc
                        ? 'Procesando pago...'
                        : calcBal < 0
                          ? `Pagar Total (${fmtAcc(tcDebtAmount)}) y dejar en 0`
                          : 'Tarjeta en $0'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const originAcc = accounts.find((a) => a.id === effectivePayOriginId);
                        setEditingTransaction(null);
                        setTxInitialDraft({
                          tipo: 'transferencia',
                          monto: tcDebtAmount > 0 ? tcDebtAmount : undefined,
                          moneda: originAcc?.currency === 'USD' ? 'USD' : 'COP',
                          cuentaOrigenId: effectivePayOriginId,
                          cuentaDestinoId: reconcilingAccount.id,
                          categoriaMacroId: 'Transferencia',
                          subcategoria: 'Pago Tarjeta de Crédito',
                          descripcion: `Pago ${reconcilingAccount.name}`,
                        });
                        setIsTxModalOpen(true);
                      }}
                      className={styles.reconcileSecondaryBtn}
                    >
                      Otro monto / Fecha
                    </button>
                  </div>
                </div>
              )}

              {/* Comparador Estilo Excel: 1. Calculado | 2. Real en Banco | 3. Diferencia */}
              <div className={styles.reconcileComparisonGrid}>
                {/* 1. Saldo Calculado en la App */}
                <div className={styles.reconcileBox}>
                  <div>
                    <span className={styles.cardLabel}>1. Saldo Calculado (En la App)</span>
                    <div className={styles.patrimonyValueCyan}>{fmtAcc(calcBal)}</div>
                  </div>
                  <div className={styles.cardHintSlate}>
                    Saldo Inicial: <strong>{fmtAcc(initBal)}</strong> · Movimientos (
                    {reconcilingAccountTxAll.length}):{' '}
                    <strong className={netTxEffect >= 0 ? styles.monoEmerald : styles.monoRose}>
                      {netTxEffect >= 0 ? '+' : '-'}
                      {fmtAcc(Math.abs(netTxEffect))}
                    </strong>
                    {savedInfo.annualRate > 0 && (
                      <>
                        <br />
                        Interés Compuesto ({savedInfo.annualRate}% E.A.
                        {savedInfo.appliesWithholdingTax ? ' − 7% retefuente' : ''} ·{' '}
                        {(savedInfo.dailyRateFactor * 100).toFixed(4)}%/día):{' '}
                        <strong className={styles.monoEmerald}>
                          +{fmtAcc(savedInfo.accumulatedInterest)} acum.
                        </strong>{' '}
                        (Est. hoy: <strong>+{fmtAcc(savedInfo.estimatedDailyGain)}/día</strong>)
                      </>
                    )}
                  </div>
                  <div
                    className={styles.reconcileBtnRow}
                    style={{ marginTop: '6px', alignItems: 'center' }}
                  >
                    <label
                      htmlFor="reconcile-initial-input"
                      className={styles.cardHintSlate}
                      style={{ margin: 0 }}
                    >
                      Saldo Inicial:
                    </label>
                    <input
                      id="reconcile-initial-input"
                      type="number"
                      step="0.01"
                      value={reconcileInitialInputValue}
                      onChange={(e) => {
                        setReconcileInitialInputValue(e.target.value);
                        setReconcileSavedMsg(null);
                      }}
                      className={styles.reconcileInput}
                      style={{ width: '130px', padding: '5px 8px', fontSize: '12px' }}
                    />
                    <button
                      type="button"
                      disabled={
                        isSavingReconcile ||
                        reconcileInitialInputValue.trim() === '' ||
                        !Number.isFinite(Number(reconcileInitialInputValue))
                      }
                      onClick={() =>
                        handleSaveReconciliation(
                          reconcilingAccount.id,
                          undefined,
                          undefined,
                          Number(reconcileInitialInputValue)
                        )
                      }
                      className={styles.reconcileSecondaryBtn}
                    >
                      Guardar Inicial
                    </button>
                  </div>
                  <div
                    className={styles.reconcileBtnRow}
                    style={{ marginTop: '4px', alignItems: 'center' }}
                  >
                    <label
                      htmlFor="reconcile-rate-input"
                      className={styles.cardHintSlate}
                      style={{ margin: 0 }}
                    >
                      Tasa E.A. (%):
                    </label>
                    <input
                      id="reconcile-rate-input"
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={reconcileRateInputValue}
                      onChange={(e) => {
                        setReconcileRateInputValue(e.target.value);
                        setReconcileSavedMsg(null);
                      }}
                      className={styles.reconcileInput}
                      style={{ width: '90px', padding: '5px 8px', fontSize: '12px' }}
                    />
                    <button
                      type="button"
                      disabled={
                        isSavingReconcile ||
                        reconcileRateInputValue.trim() === '' ||
                        !Number.isFinite(Number(reconcileRateInputValue))
                      }
                      onClick={() =>
                        handleSaveReconciliation(
                          reconcilingAccount.id,
                          undefined,
                          Number(reconcileRateInputValue)
                        )
                      }
                      className={styles.reconcileSecondaryBtn}
                    >
                      Guardar % E.A.
                    </button>
                  </div>
                </div>

                {/* 2. Saldo Real en el Banco (Editable) */}
                <div className={styles.reconcileBox}>
                  <div>
                    <label htmlFor="reconcile-bank-input" className={styles.cardLabel}>
                      2. Saldo Real (En tu Banco / Efectivo)
                    </label>
                    <div className={styles.reconcileInputRow}>
                      <input
                        id="reconcile-bank-input"
                        type="number"
                        step="0.01"
                        placeholder={`ej. ${calcBal}`}
                        value={reconcileInputValue}
                        onChange={(e) => {
                          setReconcileInputValue(e.target.value);
                          setReconcileSavedMsg(null);
                        }}
                        className={styles.reconcileInput}
                      />
                    </div>
                  </div>
                  <div className={styles.reconcileBtnRow}>
                    <button
                      type="button"
                      disabled={
                        isSavingReconcile ||
                        reconcileInputValue.trim() === '' ||
                        !Number.isFinite(Number(reconcileInputValue))
                      }
                      onClick={() =>
                        handleSaveReconciliation(
                          reconcilingAccount.id,
                          Number(reconcileInputValue)
                        )
                      }
                      className={styles.reconcileSaveBtn}
                    >
                      {isSavingReconcile ? 'Guardando...' : 'Guardar Saldo Banco'}
                    </button>
                    <button
                      type="button"
                      disabled={isSavingReconcile}
                      onClick={() => handleSaveReconciliation(reconcilingAccount.id, calcBal)}
                      className={styles.reconcileSecondaryBtn}
                      title="Marca la cuenta como cuadrada con el saldo calculado actual"
                    >
                      = Igualar al Calculado
                    </button>
                    {savedInfo.hasReconciled && (
                      <button
                        type="button"
                        disabled={isSavingReconcile}
                        onClick={() => handleSaveReconciliation(reconcilingAccount.id, null)}
                        className={styles.reconcileSecondaryBtn}
                      >
                        Limpiar
                      </button>
                    )}
                    {reconcileSavedMsg && (
                      <span className={styles.monoEmerald} style={{ fontSize: '11px' }}>
                        ✓ {reconcileSavedMsg}
                      </span>
                    )}
                  </div>
                </div>

                {/* 3. Diferencia / Semáforo de Validación */}
                <div
                  className={
                    liveIsDiscrepant
                      ? styles.reconcileBoxDiscrepancy
                      : liveIsMatched
                        ? styles.reconcileBoxMatched
                        : styles.reconcileBox
                  }
                >
                  <div>
                    <span className={styles.cardLabel}>
                      3. Diferencia (Banco vs. Calculado)
                    </span>
                    {liveDiff === null ? (
                      <div className={styles.kpiValueWhite}>Sin validar aún</div>
                    ) : liveIsMatched ? (
                      <div className={styles.patrimonyValueEmerald}>
                        ✓ {fmtAcc(0)} (Cuadrado)
                      </div>
                    ) : (
                      <div className={styles.patrimonyValueRose}>
                        ⚠️ {liveDiff > 0 ? '+' : '-'}
                        {fmtAcc(Math.abs(liveDiff))}
                      </div>
                    )}
                  </div>

                  {liveDiff === null ? (
                    <div className={styles.cardHintSlate}>
                      Ingresa el saldo que ves en tu banco para verificar si coincide con la app.
                    </div>
                  ) : liveIsMatched ? (
                    <div className={styles.cardHintSlate}>
                      <CheckCircle2
                        className={styles.btnIcon}
                        style={{ verticalAlign: 'middle', marginRight: '4px', color: '#34d399' }}
                      />
                      El saldo calculado coincide exactamente con el valor real de tu banco.
                    </div>
                  ) : (
                    <div>
                      <div className={styles.cardHintSlate}>
                        {liveDiff < 0
                          ? `Hay ${fmtAcc(Math.abs(liveDiff))} menos en el banco que en la app (posible gasto o cobro no anotado).`
                          : `Hay ${fmtAcc(Math.abs(liveDiff))} más en el banco que en la app (posible ingreso no anotado o gasto registrado de más).`}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTransaction(null);
                          setTxInitialDraft({
                            tipo: liveDiff < 0 ? 'gasto' : 'ingreso',
                            monto: Number(Math.abs(liveDiff).toFixed(2)),
                            moneda: reconcilingAccount.currency === 'USD' ? 'USD' : 'COP',
                            cuentaOrigenId: reconcilingAccount.id,
                            categoriaMacroId:
                              liveDiff < 0 ? 'Otros' : 'Ingresos Variables',
                            subcategoria:
                              liveDiff < 0 ? 'Otros gastos' : 'Otros ingresos variables',
                            descripcion: 'Ajuste / movimiento detectado en conciliación bancaria',
                          });
                          setIsTxModalOpen(true);
                        }}
                        className={styles.reconcileFixActionBtn}
                      >
                        <Plus className={styles.btnIcon} />
                        <span>
                          Registrar {liveDiff < 0 ? 'Gasto' : 'Ingreso'} faltante por{' '}
                          {fmtAcc(Math.abs(liveDiff))}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Barra de herramientas del historial de la cuenta */}
              <div className={styles.reconcileToolbar}>
                <div>
                  <h3 className={styles.taxonomyTitle}>
                    Movimientos de {reconcilingAccount.name} ({reconcilingAccountTransactions.length}{' '}
                    {reconcilingAccountTransactions.length === 1 ? 'registro' : 'registros'})
                  </h3>
                  <p className={styles.taxonomySubtitle}>
                    Revisa, edita o elimina movimientos de esta cuenta para investigar cualquier
                    diferencia.
                  </p>
                </div>

                <div className={styles.actionControls}>
                  <input
                    type="search"
                    placeholder="Buscar por descripción, categoría o monto..."
                    value={reconcileSearchQuery}
                    onChange={(e) => setReconcileSearchQuery(e.target.value)}
                    className={styles.reconcileSearchInput}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTransaction(null);
                      setTxInitialDraft({
                        tipo: 'gasto',
                        moneda: reconcilingAccount.currency === 'USD' ? 'USD' : 'COP',
                        cuentaOrigenId: reconcilingAccount.id,
                      });
                      setIsTxModalOpen(true);
                    }}
                    className={styles.primaryBtn}
                  >
                    <Plus className={styles.btnIcon} />
                    <span>+ Movimiento en {reconcilingAccount.name}</span>
                  </button>
                </div>
              </div>

              {deleteError && (
                <div className={styles.errorCard}>
                  <span>{deleteError}</span>
                </div>
              )}

              {/* Tabla de movimientos de la cuenta */}
              {reconcilingAccountTransactions.length === 0 ? (
                <div className={styles.stateCard}>
                  No se encontraron movimientos para {reconcilingAccount.name}.
                </div>
              ) : (
                <div className={styles.tableWrapper}>
                  <table className={styles.table}>
                    <thead className={styles.tableHead}>
                      <tr>
                        <th className={styles.th}>Fecha</th>
                        <th className={styles.th}>Descripción</th>
                        <th className={styles.th}>Categoría / Subcategoría</th>
                        <th className={styles.th}>Tipo</th>
                        <th className={styles.thRight}>Impacto en {reconcilingAccount.name}</th>
                        <th className={styles.thRight}>Acción</th>
                      </tr>
                    </thead>
                    <tbody className={styles.tableBody}>
                      {reconcilingAccountTransactions.map((tx) => {
                        const isDestInflow =
                          tx.destination_account_id === reconcilingAccount.id &&
                          (tx.category_type === 'TRANSFERENCIA' ||
                            tx.category_type === 'AHORRO' ||
                            tx.category_type === 'INVERSION');
                        const hasCustomDestAmount =
                          isDestInflow &&
                          tx.destination_amount !== null &&
                          tx.destination_amount !== undefined &&
                          tx.destination_amount !== '';
                        const txAmount = hasCustomDestAmount
                          ? Number(tx.destination_amount || 0)
                          : Number(tx.amount || 0);
                        const isPositiveForThisAccount =
                          (tx.account_id === reconcilingAccount.id &&
                            (tx.category_type === 'INGRESO_FIJO' ||
                              tx.category_type === 'INGRESO_VARIABLE')) ||
                          isDestInflow;
                        const isConfirming = confirmDeleteTxId === tx.id;
                        const isDeleting = deletingTxId === tx.id;
                        const fmtTx = isDestInflow
                          ? reconcilingAccount.currency === 'USD'
                            ? formatCurrencyUSD
                            : formatCurrencyCOP
                          : tx.currency === 'USD'
                            ? formatCurrencyUSD
                            : formatCurrencyCOP;

                        return (
                          <tr key={tx.id} className={styles.tr}>
                            <td className={styles.tdDate}>{tx.date}</td>
                            <td className={styles.tdMonth}>
                              {tx.description || tx.sub_category_name}
                            </td>
                            <td className={styles.tdCategory}>
                              <span className={styles.txCategoryMain}>{tx.category_name}</span>
                              <span className={styles.txSubcategoryMuted}>
                                {' '}
                                · {tx.sub_category_name}
                              </span>
                            </td>
                            <td className={styles.tdType}>
                              <span
                                className={
                                  isPositiveForThisAccount
                                    ? styles.txTypeBadgeEmerald
                                    : tx.category_type === 'GASTO'
                                      ? styles.txTypeBadgeRose
                                      : styles.txTypeBadgeCyan
                                }
                              >
                                {formatCategoryTypeLabel(tx.category_type)}
                              </span>
                            </td>
                            <td
                              className={
                                isPositiveForThisAccount ? styles.tdIncome : styles.tdExpense
                              }
                            >
                              {isPositiveForThisAccount ? '+' : '-'}
                              {fmtTx(txAmount)}
                            </td>
                            <td className={styles.tdAction}>
                              {isConfirming ? (
                                <div className={styles.confirmActionGroup}>
                                  <button
                                    type="button"
                                    disabled={isDeleting}
                                    onClick={() => handleDeleteTransaction(tx.id)}
                                    className={styles.confirmDeleteBtn}
                                  >
                                    {isDeleting ? 'Eliminando...' : 'Confirmar'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeleting}
                                    onClick={() => setConfirmDeleteTxId(null)}
                                    className={styles.cancelDeleteBtn}
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <div className={styles.actionBtnGroup}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTransaction(tx);
                                      setTxInitialDraft(null);
                                      setIsTxModalOpen(true);
                                    }}
                                    className={styles.editTxBtn}
                                  >
                                    <Pencil className={styles.deleteIcon} />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTxId(tx.id)}
                                    className={styles.deleteTxBtn}
                                  >
                                    <Trash2 className={styles.deleteIcon} />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Top Bar Navigation */}
      <header className={styles.header}>
        {/* Brand Zone */}
        <div className={styles.brandZone}>
          <div className={styles.brandIconBox}>
            <Wallet className={styles.brandIcon} />
          </div>
          <div>
            <div className={styles.brandTitleRow}>
              <h1 className={styles.brandTitle}>Financial Management & Cash Flow</h1>
              <span className={styles.liveBadge}>
                <span className={styles.liveDot} />
                Neon DB En Vivo
              </span>
            </div>
            <p className={styles.brandSubtitle}>
              Motor de Consolidación Financiera · {mainCurrency} ($)
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className={styles.actionControls}>
          <button
            onClick={() => {
              setEditingTransaction(null);
              setTxInitialDraft(null);
              setIsTxModalOpen(true);
            }}
            className={styles.primaryBtn}
          >
            <Plus className={styles.btnIcon} />
            <span>+ Nueva Transacción</span>
          </button>

          <button onClick={() => setIsAccountModalOpen(true)} className={styles.secondaryCyanBtn}>
            <Wallet className={styles.btnIcon} />
            <span>+ Nueva Cuenta</span>
          </button>

          <button
            onClick={() => {
              setEditingHolding(null);
              setIsStockModalOpen(true);
            }}
            className={styles.secondaryCyanBtn}
          >
            <TrendingUp className={styles.btnIcon} />
            <span>+ Acción / ETF</span>
          </button>

          <button
            onClick={() => {
              setEditingPatrimonyItem(null);
              setIsAssetModalOpen(true);
            }}
            className={styles.secondaryCyanBtn}
          >
            <Building className={styles.btnIcon} />
            <span>+ Activo / Deuda</span>
          </button>

          <button
            onClick={() => setIsAiModalOpen(true)}
            className={styles.secondaryCyanBtn}
            style={{
              backgroundColor: 'rgba(168, 85, 247, 0.14)',
              borderColor: 'rgba(192, 132, 252, 0.45)',
              color: '#e9d5ff',
            }}
            title="Abrir Copiloto Financiero IA (Contexto Neon DB + Configuración de API Key por usuario)"
          >
            <Sparkles className={styles.btnIcon} style={{ color: '#c084fc' }} />
            <span>Copiloto IA</span>
          </button>

          <button
            onClick={() => setIsCategoriesModalOpen(true)}
            className={styles.secondaryCyanBtn}
            title="Ver catálogo de categorías globales y administrar tus categorías o subcategorías personalizadas"
          >
            <Tags className={styles.btnIcon} />
            <span>Categorías</span>
          </button>

          <button onClick={() => setIsPeriodModalOpen(true)} className={styles.periodBtn}>
            <Calendar className={styles.mutedIcon} />
            <span>
              Período: <strong className={styles.periodStrong}>{periodLabel}</strong>
            </span>
          </button>

          <button
            onClick={onLogout}
            title="Volver a pantalla de inicio de sesión"
            className={styles.logoutBtn}
          >
            <LogOut className={styles.btnIcon} />
            <span className={styles.logoutLabel}>Cerrar Sesión</span>
          </button>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className={styles.main}>
        {/* Navigation Tabs */}
        <div className={styles.tabsBar}>
          <button
            onClick={() => setActiveTab('resumen')}
            className={`${styles.tabBtn} ${
              activeTab === 'resumen' ? styles.tabBtnActiveEmerald : ''
            }`}
          >
            Resumen General & Liquidez
          </button>
          <button
            onClick={() => setActiveTab('taxonomia')}
            className={`${styles.tabBtn} ${
              activeTab === 'taxonomia' ? styles.tabBtnActiveCyan : ''
            }`}
          >
            Taxonomía & Análisis Visual
          </button>
          <button
            onClick={() => setActiveTab('mensual')}
            className={`${styles.tabBtn} ${
              activeTab === 'mensual' ? styles.tabBtnActivePurple : ''
            }`}
          >
            Registro Flujo Mensual
          </button>
        </div>

        {isLoading && (
          <div className={styles.stateCard}>
            Sincronizando datos financieros desde Neon PostgreSQL...
          </div>
        )}

        {error && (
          <div className={styles.errorCard}>
            <span>
              {error instanceof Error
                ? error.message
                : 'Error al consultar la base de datos.'}
            </span>
          </div>
        )}

        {!isLoading && !error && activeTab === 'resumen' && (
          <div className={styles.tabContent}>
            {/* 1. DINERO DISPONIBLE • LIQUIDEZ INMEDIATA */}
            <div className={styles.liquidityHero}>
              <div className={styles.heroGlow} />

              <div className={styles.heroGrid}>
                <div className={styles.heroLeft}>
                  <div className={styles.heroTag}>
                    <span className={styles.heroTagDot} />
                    <span>Dinero Disponible · Liquidez Inmediata</span>
                  </div>

                  <div>
                    <h2 className={styles.heroTitle}>Cuentas Operativas & Efectivo en Mano</h2>
                    <p className={styles.heroSubtitle}>
                      {copLiquidAccounts.length > 0
                        ? copLiquidAccounts.map((acc) => `${acc.name} (${acc.type})`).join(' · ')
                        : 'Sin cuentas operativas COP registradas'}
                    </p>
                  </div>

                  <div className={styles.heroBalanceBlock}>
                    <span className={styles.heroBalanceLabel}>Saldo Disponible al Instante (COP)</span>
                    <div className={styles.heroBalanceValue}>
                      <span className={styles.heroCurrencySymbol}>$</span>
                      <span>{formatNumberCOP(totalImmediateLiquidityCop)}</span>
                    </div>
                    <div
                      style={{
                        marginTop: '6px',
                        fontSize: '0.88rem',
                        color: '#fbbf24',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>Disponible en USD: {formatCurrencyUSD(totalImmediateLiquidityUsd)}</span>
                      <span
                        style={{
                          fontSize: '0.76rem',
                          color: '#94a3b8',
                          fontWeight: 400,
                        }}
                      >
                        (≈ {formatCurrencyCOP(totalImmediateLiquidityUsd * trm)} COP
                        {usdLiquidAccounts.length > 0
                          ? ` · ${usdLiquidAccounts.map((a) => a.name).join(' · ')}`
                          : ''}
                        )
                      </span>
                    </div>
                    <div
                      style={{
                        marginTop: '6px',
                        paddingTop: '6px',
                        borderTop: '1px solid rgba(51, 65, 85, 0.55)',
                        fontSize: '0.84rem',
                        color: '#67e8f9',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>
                        Sumatoria Disponible (COP + USD):{' '}
                        {formatCurrencyCOP(totalImmediateLiquidityConsolidatedCop)}
                      </span>
                    </div>
                  </div>

                  <div className={styles.heroActionsRow}>
                    <div className={styles.heroAccessibleBadge}>
                      <span>✓ 100% Accesible para Flujo de Caja Operativo</span>
                    </div>

                    {accounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          openAccountReconciliation(
                            discrepantAccounts[0]?.id || accounts[0].id
                          )
                        }
                        className={
                          discrepantAccounts.length > 0
                            ? styles.reconcileHeroBtnAlert
                            : styles.reconcileHeroBtn
                        }
                      >
                        {discrepantAccounts.length > 0 ? (
                          <>
                            <AlertTriangle className={styles.btnIcon} />
                            <span>
                              {discrepantAccounts.length}{' '}
                              {discrepantAccounts.length === 1
                                ? 'cuenta con descuadre'
                                : 'cuentas con descuadre'}{' '}
                              · Revisar
                            </span>
                          </>
                        ) : (
                          <>
                            <Scale className={styles.btnIcon} />
                            <span>Conciliar Saldos con Banco</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub-account badges from Neon DB (Clicables para Conciliación Estilo Excel) */}
                <div className={styles.subAccountsGrid}>
                  {copLiquidAccounts.map((acc, idx) => {
                    const rec = getAccountReconciliation(acc, accounts);
                    const cardClass = rec.isDiscrepant
                      ? styles.subAccountCardDiscrepancy
                      : rec.isMatched
                        ? styles.subAccountCardMatched
                        : styles.subAccountCardInteractive;

                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => openAccountReconciliation(acc.id)}
                        className={cardClass}
                        title="Haz clic para ver detalle de movimientos y validar saldo real con el banco"
                      >
                        <div>
                          <div className={styles.subAccountTopRow}>
                            <span className={styles.subAccountLabel}>{acc.name}</span>
                            {rec.isDiscrepant && (
                              <span className={styles.reconcileStatusBadgeRed}>⚠️ Descuadre</span>
                            )}
                            {rec.isMatched && (
                              <span className={styles.reconcileStatusBadgeGreen}>✓ Cuadrado</span>
                            )}
                          </div>
                          <div className={styles.subAccountTitle}>
                            {acc.type}
                            {rec.annualRate > 0 ? ` · ${rec.annualRate}% E.A.` : ''}
                          </div>
                          <div
                            className={
                              rec.isDiscrepant
                                ? styles.subAccountAmountRose
                                : idx % 2 === 0
                                  ? styles.subAccountAmountEmerald
                                  : styles.subAccountAmountCyan
                            }
                          >
                            {formatCurrencyCOP(Number(acc.current_balance))}
                          </div>
                          {rec.annualRate > 0 && rec.estimatedDailyGain > 0 && (
                            <div className={styles.reconcileBankLineMuted}>
                              +{formatCurrencyCOP(rec.estimatedDailyGain)}/día
                              {rec.accumulatedInterest > 0
                                ? ` · Acum: +${formatCurrencyCOP(rec.accumulatedInterest)}`
                                : ''}
                            </div>
                          )}
                        </div>

                        {rec.isDiscrepant && rec.bankBalance !== null && rec.diff !== null ? (
                          <div>
                            <div className={styles.reconcileBankLineMuted}>
                              Banco: {formatCurrencyCOP(rec.bankBalance)}
                            </div>
                            <div className={styles.reconcileDiffLineRed}>
                              Dif: {rec.diff > 0 ? '+' : '-'}
                              {formatCurrencyCOP(Math.abs(rec.diff))}
                            </div>
                          </div>
                        ) : rec.isMatched ? (
                          <div className={styles.reconcileBankLineMuted}>
                            Igual al banco · Ver detalle →
                          </div>
                        ) : (
                          <div className={styles.reconcileHintLink}>Validar saldo banco →</div>
                        )}
                      </button>
                    );
                  })}

                  {creditCardAccounts.map((acc) => {
                    const balance = Number(acc.current_balance || 0);
                    const hasDebt = balance < 0;
                    const fmtAcc =
                      acc.currency === 'USD' ? formatCurrencyUSD : formatCurrencyCOP;
                    const formattedDebt = fmtAcc(Math.abs(balance));
                    const rec = getAccountReconciliation(acc, accounts);
                    const cardClass = rec.isDiscrepant
                      ? styles.subAccountCardDiscrepancy
                      : hasDebt
                        ? styles.subAccountCardRose
                        : styles.subAccountCardInteractive;

                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => openAccountReconciliation(acc.id)}
                        className={cardClass}
                        title="Haz clic para conciliar tarjeta de crédito"
                      >
                        <div>
                          <div className={styles.subAccountTopRow}>
                            <span className={styles.subAccountLabel}>{acc.name}</span>
                            {rec.isDiscrepant && (
                              <span className={styles.reconcileStatusBadgeRed}>⚠️ Descuadre</span>
                            )}
                            {rec.isMatched && (
                              <span className={styles.reconcileStatusBadgeGreen}>✓ Cuadrado</span>
                            )}
                          </div>
                          <div className={styles.subAccountTitle}>{acc.type}</div>
                          <div
                            className={
                              hasDebt || rec.isDiscrepant
                                ? styles.subAccountAmountRose
                                : styles.subAccountAmountEmerald
                            }
                          >
                            {hasDebt ? `Deuda Actual: ${formattedDebt}` : `${formattedDebt} (Al día)`}
                          </div>
                        </div>
                        {rec.isDiscrepant && rec.diff !== null ? (
                          <div className={styles.reconcileDiffLineRed}>
                            Dif: {rec.diff > 0 ? '+' : '-'}
                            {fmtAcc(Math.abs(rec.diff))}
                          </div>
                        ) : (
                          <div className={styles.reconcileHintLink}>Validar saldo TC →</div>
                        )}
                      </button>
                    );
                  })}

                  {usdLiquidAccounts.map((acc) => {
                    const rec = getAccountReconciliation(acc, accounts);
                    const cardClass = rec.isDiscrepant
                      ? styles.subAccountCardDiscrepancy
                      : rec.isMatched
                        ? styles.subAccountCardMatched
                        : styles.subAccountCardInteractive;

                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => openAccountReconciliation(acc.id)}
                        className={cardClass}
                        title={`Haz clic para ver detalle y conciliar ${acc.name} (USD)`}
                      >
                        <div>
                          <div className={styles.subAccountTopRow}>
                            <span className={styles.subAccountLabel}>{acc.name}</span>
                            {rec.isDiscrepant && (
                              <span className={styles.reconcileStatusBadgeRed}>⚠️ Descuadre</span>
                            )}
                            {rec.isMatched && (
                              <span className={styles.reconcileStatusBadgeGreen}>✓ Cuadrado</span>
                            )}
                          </div>
                          <div className={styles.subAccountTitle}>
                            {acc.type} · Disponible USD
                            {rec.annualRate > 0 ? ` · ${rec.annualRate}% E.A.` : ''}
                          </div>
                          <div
                            className={
                              rec.isDiscrepant
                                ? styles.subAccountAmountRose
                                : styles.subAccountAmountAmber
                            }
                          >
                            {formatCurrencyUSD(Number(acc.current_balance || 0))}
                          </div>
                        </div>
                        {rec.isDiscrepant && rec.bankBalance !== null && rec.diff !== null ? (
                          <div>
                            <div className={styles.reconcileBankLineMuted}>
                              Banco: {formatCurrencyUSD(rec.bankBalance)}
                            </div>
                            <div className={styles.reconcileDiffLineRed}>
                              Dif: {rec.diff > 0 ? '+' : '-'}
                              {formatCurrencyUSD(Math.abs(rec.diff))}
                            </div>
                          </div>
                        ) : rec.isMatched ? (
                          <div className={styles.reconcileBankLineMuted}>
                            Igual al banco · Ver detalle →
                          </div>
                        ) : (
                          <div className={styles.reconcileHintLink}>Validar cuenta USD →</div>
                        )}
                      </button>
                    );
                  })}

                  <div className={styles.subAccountCard}>
                    <div className={styles.subAccountLabel}>Disponibilidad</div>
                    <div className={styles.subAccountTitleEmerald}>Inmediata (T+0)</div>
                    <div className={styles.subAccountNote}>Sin restricciones</div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. RESUMEN EJECUTIVO • PERÍODO O CONSOLIDADO ANUAL */}
            <div className={styles.sectionBlock}>
              <div className={styles.sectionHeading}>
                <span>
                  Resumen Ejecutivo ·{' '}
                  {selectedPeriod === 'ALL' ? 'Consolidado Anual 2026' : periodLabel}
                </span>
              </div>

              <div className={styles.kpiGrid5}>
                {/* Ingresos Totales */}
                <div className={styles.kpiCard}>
                  <div className={styles.kpiHeader}>
                    <span>Ingresos Totales</span>
                    <span className={styles.iconBadgeEmerald}>
                      <ArrowUpRight className={styles.btnIcon} />
                    </span>
                  </div>
                  <div className={styles.kpiValueWhite}>{formatCurrencyCOP(totalIncomeYear)}</div>
                  <div className={styles.kpiMetaEmerald}>
                    {selectedPeriod === 'ALL'
                      ? `● Acumulado (${monthlyRows.length} ${
                          monthlyRows.length === 1 ? 'mes' : 'meses'
                        })`
                      : `● Mes (${periodLabel})`}
                  </div>
                </div>

                {/* Gastos Totales */}
                <div className={styles.kpiCard}>
                  <div className={styles.kpiHeader}>
                    <span>Gastos Totales</span>
                    <span className={styles.iconBadgeRose}>
                      <ArrowDownRight className={styles.btnIcon} />
                    </span>
                  </div>
                  <div className={styles.kpiValueWhite}>
                    {formatCurrencyCOP(totalExpensesYear)}
                  </div>
                  <div className={styles.kpiMetaMuted}>
                    COP: {formatCompactMillionsCOP(totalExpensesCopOnly)} · USD:{' '}
                    {formatCurrencyUSD(totalExpensesUsdOnly)}
                  </div>
                </div>

                {/* Balance Neto */}
                <div className={styles.kpiCard}>
                  <div className={styles.kpiHeader}>
                    <span>Balance Neto</span>
                    <span className={styles.iconBadgeTeal}>
                      <Scale className={styles.btnIcon} />
                    </span>
                  </div>
                  <div className={styles.kpiValueEmerald}>{formatCurrencyCOP(netBalanceYear)}</div>
                  <div className={styles.kpiMetaMuted}>
                    {netBalanceYear >= 0 ? 'Superávit en período' : 'Déficit en período'}
                  </div>
                </div>

                {/* Tasa de Ahorro */}
                <div className={styles.kpiCard}>
                  <div className={styles.kpiHeader}>
                    <span>Tasa de Ahorro</span>
                    <span className={styles.iconBadgePurple}>
                      <Rocket className={styles.btnIcon} />
                    </span>
                  </div>
                  <div className={styles.kpiValuePurple}>{savingsRateYear}%</div>
                  <div className={styles.progressTrack}>
                    <div
                      className={styles.progressFillPurple}
                      style={{ width: `${Math.max(0, Math.min(100, savingsRateYear))}%` }}
                    />
                  </div>
                  <div className={styles.kpiMetaSmall}>Meta: {savingsGoalPct}%</div>
                </div>

                {/* Patrimonio Neto */}
                <div className={styles.kpiCard}>
                  <div className={styles.kpiHeader}>
                    <span>Patrimonio Neto</span>
                    <span className={styles.iconBadgeCyan}>
                      <Shield className={styles.btnIcon} />
                    </span>
                  </div>
                  <div className={styles.kpiValueCyan}>{formatCurrencyCOP(netWorth)}</div>
                  <div className={styles.kpiMetaSplit}>
                    <span className={styles.monoEmerald}>
                      Act: {formatCompactMillionsCOP(totalAssets)}
                    </span>
                    <span className={styles.monoRose}>
                      Deuda: {formatCompactMillionsCOP(totalLiabilities)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Cards de Distinción de Gastos por Moneda: Gastos en COP, Gastos en USD y Gastos Totales */}
              <div className={styles.usdGrid3} style={{ marginTop: '0.85rem' }}>
                <div className={styles.savingsCardCop}>
                  <span className={styles.cardLabel}>Gastos en COP (Moneda Local)</span>
                  <div className={styles.patrimonyValueRose} style={{ fontSize: '1.25rem' }}>
                    {formatCurrencyCOP(totalExpensesCopOnly)}
                  </div>
                  <div className={styles.cardHintMuted}>
                    {expensesCopTx.length}{' '}
                    {expensesCopTx.length === 1 ? 'movimiento' : 'movimientos'} en cuentas COP (
                    {selectedPeriod === 'ALL' ? 'Año 2026' : periodLabel})
                  </div>
                </div>

                <div className={styles.savingsCardUsd}>
                  <span className={styles.cardLabel}>
                    Gastos en USD (
                    {usdLiquidAccounts.length > 0
                      ? usdLiquidAccounts.map((a) => a.name).join(', ')
                      : 'Cuentas USD'}
                    )
                  </span>
                  <div className={styles.cardValueAmber}>
                    {formatCurrencyUSD(totalExpensesUsdOnly)}
                  </div>
                  <div className={styles.cardHintSlate}>
                    ≈ {formatCurrencyCOP(totalExpensesUsdInCop)} COP a TRM · {expensesUsdTx.length}{' '}
                    {expensesUsdTx.length === 1 ? 'movimiento' : 'movimientos'}
                  </div>
                </div>

                <div className={styles.savingsCardCop}>
                  <span className={styles.cardLabel}>Gastos Totales Consolidados (COP + USD)</span>
                  <div className={styles.cardValueCyanLight}>
                    {formatCurrencyCOP(totalExpensesYear)}
                  </div>
                  <div className={styles.cardHintMuted}>
                    Sumatoria: {formatCurrencyCOP(totalExpensesCopOnly)} +{' '}
                    {formatCurrencyUSD(totalExpensesUsdOnly)} (a TRM)
                  </div>
                </div>
              </div>
            </div>

            {/* 3. ESTRUCTURA DE AHORRO E INVERSIÓN MULTIDIVISA */}
            <div className={styles.sectionBlock}>
              <div className={styles.sectionTitleRow}>
                <div className={styles.sectionHeading}>
                  <span>Estructura de Ahorro e Inversión Multidivisa (COP / USD)</span>
                </div>
                <span className={styles.trmBadge}>TRM: {formatCurrencyCOP(trm)} COP</span>
              </div>

              <div className={styles.savingsGrid4}>
                <div
                  className={styles.savingsCardCop}
                  style={{ cursor: copSavingsAccounts.length > 0 ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (copSavingsAccounts[0]) {
                      openAccountReconciliation(copSavingsAccounts[0].id);
                    }
                  }}
                  title={
                    copSavingsAccounts[0]
                      ? `Haz clic para ver detalle y conciliación de ${copSavingsAccounts[0].name}`
                      : undefined
                  }
                >
                  <span className={styles.cardLabel}>
                    Ahorro Total COP
                    {copSavingsAccounts.length > 0
                      ? ` (${copSavingsAccounts.map((a) => a.name).join(', ')})`
                      : ''}
                  </span>
                  <div className={styles.cardValueEmerald}>
                    {formatCurrencyCOP(totalSavingsCop)}
                  </div>
                  <div className={styles.cardHintMuted}>
                    {copSavingsAccounts.length > 0 &&
                    getAccountReconciliation(copSavingsAccounts[0], accounts).annualRate > 0 ? (
                      <>
                        {getAccountReconciliation(copSavingsAccounts[0], accounts).annualRate}% E.A.
                        · +
                        {formatCurrencyCOP(
                          getAccountReconciliation(copSavingsAccounts[0], accounts)
                            .estimatedDailyGain
                        )}
                        /día · Ver detalle →
                      </>
                    ) : (
                      'Cuentas y movimientos tipo Ahorro'
                    )}
                  </div>
                </div>

                <div className={styles.savingsCardCop}>
                  <span className={styles.cardLabel}>Inversión Total COP</span>
                  <div className={styles.cardValueCyan}>
                    {formatCurrencyCOP(totalInvestmentCop)}
                  </div>
                  <div className={styles.cardHintMuted}>Inversiones en moneda local</div>
                </div>

                <div className={styles.savingsCardCop}>
                  <span className={styles.cardLabel}>Ahorro (Período)</span>
                  <div className={styles.cardValueEmerald}>
                    {formatCurrencyCOP(totalSavingsTransferred)}
                  </div>
                  <div className={styles.cardHintMuted}>Ahorro transferido en transacciones</div>
                </div>

                <div className={styles.savingsCardCop}>
                  <span className={styles.cardLabel}>Liquidez + Inversión Consolidada</span>
                  <div className={styles.cardValueCyanLight}>
                    {formatCurrencyCOP(totalConsolidatedSavingsCop)}
                  </div>
                  <div className={styles.cardHintMuted}>Consolidado COP + USD a TRM</div>
                </div>
              </div>

              {/* USD Row */}
              <div className={styles.usdGrid3}>
                <div
                  className={styles.savingsCardUsd}
                  style={{ cursor: usdSavingsAccounts.length > 0 ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (usdSavingsAccounts[0]) {
                      openAccountReconciliation(usdSavingsAccounts[0].id);
                    }
                  }}
                  title={
                    usdSavingsAccounts[0]
                      ? `Haz clic para ver detalle y conciliación de ${usdSavingsAccounts[0].name} (USD)`
                      : undefined
                  }
                >
                  <span className={styles.cardLabel}>
                    Ahorro Total USD
                    {usdSavingsAccounts.length > 0
                      ? ` (${usdSavingsAccounts.map((a) => a.name).join(', ')})`
                      : ''}
                  </span>
                  <div className={styles.cardValueEmerald}>
                    {formatCurrencyUSD(totalSavingsUsd)}
                  </div>
                  <div className={styles.cardHintSlate}>
                    ≈ {formatCurrencyCOP(totalSavingsUsd * trm)} COP
                    {usdSavingsAccounts.length > 0 ? ' · Ver detalle →' : ''}
                  </div>
                </div>

                <div
                  className={styles.savingsCardUsd}
                  style={{ cursor: portfolio.length > 0 ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (portfolio.length > 0) {
                      setIsPortfolioExpanded((prev) => !prev);
                    }
                  }}
                  title={
                    portfolio.length > 0
                      ? 'Haz clic para mostrar u ocultar el detalle de tus acciones en USD'
                      : undefined
                  }
                >
                  <span className={styles.cardLabel}>
                    Inversión Total USD (Portafolio){' '}
                    {portfolio.length > 0 ? (isPortfolioExpanded ? '▾' : '▸') : ''}
                  </span>
                  <div className={styles.cardValuePurple}>
                    {formatCurrencyUSD(totalPortfolioUsd)}
                  </div>
                  <div className={styles.cardHintSlate}>
                    Disp. en Stocks (Broker):{' '}
                    <strong className={styles.monoCyan}>
                      {formatCurrencyUSD(totalBrokerCashUsd)}
                    </strong>{' '}
                    · ≈ {formatCurrencyCOP((totalPortfolioUsd + totalBrokerCashUsd) * trm)} COP (
                    {portfolioTickersLabel})
                  </div>
                </div>

                <div
                  className={styles.savingsCardUsd}
                  style={{ cursor: usdDisplayAccounts.length > 0 ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (usdDisplayAccounts[0]) {
                      openAccountReconciliation(usdDisplayAccounts[0].id);
                    }
                  }}
                >
                  <span className={styles.cardLabel}>Total Cuentas en USD (Ahorro + Disponible)</span>
                  <div className={styles.cardValueAmber}>
                    {formatCurrencyUSD(totalUsdAccountsBalance)}
                  </div>
                  <div className={styles.cardHintSlate}>
                    ≈ {formatCurrencyCOP(totalUsdAccountsBalance * trm)} COP ({usdAccountNamesLabel}
                    )
                  </div>
                </div>
              </div>

              {/* DESGLOSE DE LOTES DE ACCIONES / ETFs (v_portfolio_summary) */}
              <div className={styles.portfolioLotsBlock}>
                <div className={styles.portfolioHeaderBar}>
                  <div>
                    <h3 className={styles.taxonomyTitle}>
                      Portafolio de Acciones & ETFs · Lotes de Compra ({portfolio.length}{' '}
                      {portfolio.length === 1 ? 'registro' : 'registros'})
                    </h3>
                    <p className={styles.taxonomySubtitle}>
                      Costo Invertido:{' '}
                      <strong className={styles.monoCyan}>
                        {formatCurrencyUSD(totalPortfolioCostUsd)}
                      </strong>{' '}
                      · Valor Hoy:{' '}
                      <strong className={styles.monoEmerald}>
                        {formatCurrencyUSD(totalPortfolioUsd)}
                      </strong>{' '}
                      · Ganancia/Pérdida:{' '}
                      <strong
                        className={
                          totalPortfolioPnlUsd >= 0 ? styles.monoEmerald : styles.monoRose
                        }
                      >
                        {totalPortfolioPnlUsd >= 0 ? '+' : '-'}
                        {formatCurrencyUSD(Math.abs(totalPortfolioPnlUsd))} (
                        {totalPortfolioPnlUsd >= 0 ? '+' : ''}
                        {totalPortfolioPnlPct}%)
                      </strong>
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                    {brokerAccount && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          padding: '0.4rem 0.75rem',
                          borderRadius: '0.65rem',
                          background: 'rgba(6, 182, 212, 0.09)',
                          border: '1px solid rgba(6, 182, 212, 0.28)',
                          fontSize: '0.78rem',
                        }}
                      >
                        <span style={{ color: '#94a3b8' }}>Disponible de Stocks:</span>
                        <strong className={styles.monoCyan}>
                          {formatCurrencyUSD(totalBrokerCashUsd)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => openAccountReconciliation(brokerAccount.id)}
                          style={{
                            padding: '0.2rem 0.5rem',
                            borderRadius: '0.4rem',
                            border: '1px solid rgba(148, 163, 184, 0.3)',
                            background: 'rgba(15, 23, 42, 0.6)',
                            color: '#cbd5e1',
                            fontSize: '0.72rem',
                            cursor: 'pointer',
                          }}
                          title="Ver movimientos o conciliar el saldo disponible en el Broker"
                        >
                          Detalle / Conciliar
                        </button>
                        {totalBrokerCashUsd > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const defaultDestUsd =
                                usdSavingsAccounts[0]?.id ||
                                usdLiquidAccounts[0]?.id ||
                                '';
                              setEditingTransaction(null);
                              setTxInitialDraft({
                                tipo: 'transferencia',
                                monto: Number(totalBrokerCashUsd.toFixed(2)),
                                moneda: 'USD',
                                cuentaOrigenId: brokerAccount.id,
                                cuentaDestinoId: defaultDestUsd,
                                categoriaMacroId: 'Transferencia entre cuentas',
                                subcategoria: 'Retiro de inversión a cuenta',
                                descripcion: 'Transferencia de Disponible de Stocks a cuenta USD',
                              });
                              setIsTxModalOpen(true);
                            }}
                            style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: '0.4rem',
                              border: '1px solid rgba(16, 185, 129, 0.4)',
                              background: 'rgba(16, 185, 129, 0.14)',
                              color: '#34d399',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                            title="Transferir saldo disponible del Broker a Littio, Dollarapp u otra cuenta"
                          >
                            Mover a Cuenta USD →
                          </button>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHolding(null);
                        setIsStockModalOpen(true);
                      }}
                      className={styles.secondaryCyanBtn}
                    >
                      <Plus className={styles.btnIcon} />
                      <span>+ Registrar Compra de Acción</span>
                    </button>
                  </div>
                </div>

                {deleteError && (
                  <div className={styles.errorCard}>
                    <span>{deleteError}</span>
                  </div>
                )}

                {portfolio.length === 0 ? (
                  <div className={styles.stateCard}>
                    No tienes compras de acciones registradas aún. Usa el botón "+ Registrar Compra
                    de Acción" para agregar tu primer lote.
                  </div>
                ) : (
                  <div className={styles.tableWrapper}>
                    <table className={styles.table}>
                      <thead className={styles.tableHead}>
                        <tr>
                          <th className={styles.th}>Fecha Compra</th>
                          <th className={styles.th}>Acción / ETF</th>
                          <th className={styles.thRight}>Shares</th>
                          <th className={styles.thRight}>Precio Compra</th>
                          <th className={styles.thRight}>Precio Hoy</th>
                          <th className={styles.thRight}>Invertido</th>
                          <th className={styles.thRight}>Valor Hoy</th>
                          <th className={styles.thRight}>Ganancia / Pérdida</th>
                          <th className={styles.thRight}>Acción</th>
                        </tr>
                      </thead>
                      <tbody className={styles.tableBody}>
                        {portfolio.map((lot) => {
                          const sharesNum = Number(lot.shares || 0);
                          const buyPriceNum = Number(lot.average_buy_price || 0);
                          const currentPriceNum = Number(lot.current_price || 0);
                          const costBasisNum = Number(lot.total_cost_basis || 0);
                          const marketValNum = Number(lot.current_market_value || 0);
                          const pnlNum = Number(lot.unrealized_pnl || 0);
                          const pnlPctNum = Number(lot.pnl_percentage || 0);
                          const isPositive = pnlNum >= 0;
                          const isConfirming = confirmDeleteHoldingId === lot.id;
                          const isDeleting = deletingHoldingId === lot.id;
                          const fmtMoney =
                            lot.currency === 'COP' ? formatCurrencyCOP : formatCurrencyUSD;

                          return (
                            <tr key={lot.id} className={styles.tr}>
                              <td className={styles.tdDate}>{lot.purchase_date || '—'}</td>
                              <td className={styles.tdCategory}>
                                <span className={styles.txCategoryMain}>{lot.ticker}</span>
                                <span className={styles.txSubcategoryMuted}>
                                  {' '}
                                  · {lot.security_name}
                                </span>
                              </td>
                              <td className={styles.tdRate}>
                                {sharesNum.toLocaleString('es-CO', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 6,
                                })}
                              </td>
                              <td className={styles.tdRate}>{fmtMoney(buyPriceNum)}</td>
                              <td className={styles.tdAccumulated}>{fmtMoney(currentPriceNum)}</td>
                              <td className={styles.tdRate}>{fmtMoney(costBasisNum)}</td>
                              <td className={styles.tdBalance}>{fmtMoney(marketValNum)}</td>
                              <td className={isPositive ? styles.tdIncome : styles.tdExpense}>
                                {isPositive ? '+' : '-'}
                                {fmtMoney(Math.abs(pnlNum))} ({isPositive ? '+' : ''}
                                {pnlPctNum.toFixed(2)}%)
                              </td>
                              <td className={styles.tdAction}>
                                {isConfirming ? (
                                  <div className={styles.confirmActionGroup}>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => handleDeleteHolding(lot.id)}
                                      className={styles.confirmDeleteBtn}
                                    >
                                      {isDeleting ? 'Eliminando...' : 'Confirmar'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => setConfirmDeleteHoldingId(null)}
                                      className={styles.cancelDeleteBtn}
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <div className={styles.actionBtnGroup}>
                                    <button
                                      type="button"
                                      onClick={() => setSellingHolding(lot)}
                                      className={styles.editTxBtn}
                                      style={{
                                        borderColor: 'rgba(16, 185, 129, 0.45)',
                                        color: '#34d399',
                                        background: 'rgba(16, 185, 129, 0.1)',
                                      }}
                                      title="Vender acciones de este lote y acreditar al Disponible de Stocks"
                                    >
                                      <ArrowUpRight className={styles.deleteIcon} />
                                      <span>Vender</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingHolding(lot);
                                        setIsStockModalOpen(true);
                                      }}
                                      className={styles.editTxBtn}
                                      title="Editar precio, fee o shares de este lote"
                                    >
                                      <Pencil className={styles.deleteIcon} />
                                      <span>Editar</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteHoldingId(lot.id)}
                                      className={styles.deleteTxBtn}
                                      title="Eliminar este lote de compra"
                                    >
                                      <Trash2 className={styles.deleteIcon} />
                                      <span>Eliminar</span>
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* 4. RESUMEN PATRIMONIAL */}
            <div className={styles.sectionBlock}>
              <div className={styles.sectionHeading}>
                Resumen Patrimonial · Balance General Consolidado
              </div>

              <div className={styles.patrimonyGrid3}>
                <div className={styles.patrimonyCard}>
                  <span className={styles.cardLabel}>Total Activos</span>
                  <div className={styles.patrimonyValueEmerald}>
                    {formatCurrencyCOP(totalAssets)}
                  </div>
                  <div className={styles.patrimonyDetails}>
                    <div className={styles.patrimonyRow}>
                      <span>Líquidos:</span>
                      <span className={styles.monoEmerald}>
                        {formatCompactMillionsCOP(liquidAssets)} COP ({liquidAssetsPct}%)
                      </span>
                    </div>
                    <div className={styles.patrimonyRow}>
                      <span>Fijos / Inversiones:</span>
                      <span className={styles.monoCyan}>
                        {formatCompactMillionsCOP(fixedAssets)} COP ({fixedAssetsPct}%)
                      </span>
                    </div>
                  </div>

                  {editableAssets.length > 0 && (
                    <div className={styles.patrimonyItemsList}>
                      <div className={styles.patrimonyListHeader}>
                        <span>Activos Fijos ({editableAssets.length})</span>
                        <span>Clic para editar</span>
                      </div>
                      {editableAssets.map((asset) => {
                        const isUsd = asset.currency === 'USD';
                        const copEquivalent = isUsd ? asset.amount * trm : asset.amount;
                        return (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() => {
                              setEditingPatrimonyItem(asset);
                              setIsAssetModalOpen(true);
                            }}
                            className={styles.patrimonyItemBtn}
                            title={`Editar ${asset.name} (${asset.type})`}
                          >
                            <div className={styles.patrimonyItemLeft}>
                              <span className={styles.patrimonyItemName}>{asset.name}</span>
                              <span className={styles.patrimonyItemSub}>
                                {asset.type}
                                {isUsd ? ` · Eq. ${formatCompactMillionsCOP(copEquivalent)} COP` : ''}
                              </span>
                            </div>
                            <div className={styles.patrimonyItemRight}>
                              <span className={styles.monoCyan}>
                                {isUsd
                                  ? formatCurrencyUSD(asset.amount)
                                  : `${formatCompactMillionsCOP(asset.amount)} COP`}
                              </span>
                              <span className={styles.patrimonyEditBadge}>
                                <Pencil style={{ width: '0.72rem', height: '0.72rem' }} />
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className={styles.patrimonyCard}>
                  <span className={styles.cardLabel}>Total Pasivos / Deudas</span>
                  <div className={styles.patrimonyValueRose}>
                    {formatCurrencyCOP(totalLiabilities)}
                  </div>
                  <div className={styles.patrimonyDetails}>
                    <div className={styles.patrimonyRow}>
                      <span>Apalancamiento s/ Activo:</span>
                      <span className={styles.monoRose}>{leveragePct}%</span>
                    </div>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressFillRose}
                        style={{ width: `${Math.max(0, Math.min(100, leveragePct))}%` }}
                      />
                    </div>
                  </div>

                  {editableLiabilities.length > 0 && (
                    <div className={styles.patrimonyItemsList}>
                      <div className={styles.patrimonyListHeader}>
                        <span>Deudas / Pasivos ({editableLiabilities.length})</span>
                        <span>Clic para editar</span>
                      </div>
                      {editableLiabilities.map((lia) => {
                        const isUsd = lia.currency === 'USD';
                        const hasPaidDown =
                          lia.originalAmount !== undefined &&
                          lia.originalAmount > lia.amount;
                        return (
                          <button
                            key={lia.id}
                            type="button"
                            onClick={() => {
                              setEditingPatrimonyItem(lia);
                              setIsAssetModalOpen(true);
                            }}
                            className={styles.patrimonyItemBtn}
                            title={`Editar deuda ${lia.name} (${lia.type})`}
                          >
                            <div className={styles.patrimonyItemLeft}>
                              <span className={styles.patrimonyItemName}>{lia.name}</span>
                              <span className={styles.patrimonyItemSub}>
                                {lia.type}
                                {hasPaidDown
                                  ? ` · Orig: ${
                                      isUsd
                                        ? formatCurrencyUSD(lia.originalAmount || 0)
                                        : formatCompactMillionsCOP(lia.originalAmount || 0)
                                    }`
                                  : ''}
                              </span>
                            </div>
                            <div className={styles.patrimonyItemRight}>
                              <span className={styles.monoRose}>
                                {isUsd
                                  ? formatCurrencyUSD(lia.amount)
                                  : `${formatCompactMillionsCOP(lia.amount)} COP`}
                              </span>
                              <span className={styles.patrimonyEditBadge}>
                                <Pencil style={{ width: '0.72rem', height: '0.72rem' }} />
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className={styles.patrimonyCard}>
                  <span className={styles.cardLabel}>Patrimonio Neto</span>
                  <div className={styles.patrimonyValueCyan}>{formatCurrencyCOP(netWorth)}</div>
                  <div className={styles.patrimonyDetails}>
                    <div className={styles.patrimonyRow}>
                      <span>Solvencia Patrimonial:</span>
                      <span className={styles.monoCyan}>{solvencyPct}% del activo</span>
                    </div>
                    <div className={styles.progressTrack}>
                      <div
                        className={styles.progressFillCyan}
                        style={{ width: `${Math.max(0, Math.min(100, solvencyPct))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAXONOMÍA TAB */}
        {!isLoading && !error && activeTab === 'taxonomia' && (
          <div className={styles.tabContent}>
            {deleteError && (
              <div className={styles.errorCard}>
                <span>{deleteError}</span>
              </div>
            )}

            <div className={styles.usdGrid3}>
              <div className={styles.savingsCardCop}>
                <span className={styles.cardLabel}>Gastos en COP (Moneda Local)</span>
                <div className={styles.patrimonyValueRose} style={{ fontSize: '1.25rem' }}>
                  {formatCurrencyCOP(totalExpensesCopOnly)}
                </div>
                <div className={styles.cardHintMuted}>
                  {expensesCopTx.length}{' '}
                  {expensesCopTx.length === 1 ? 'movimiento' : 'movimientos'} en cuentas COP (
                  {selectedPeriod === 'ALL' ? 'Año 2026' : periodLabel})
                </div>
              </div>

              <div className={styles.savingsCardUsd}>
                <span className={styles.cardLabel}>
                  Gastos en USD (
                  {usdLiquidAccounts.length > 0
                    ? usdLiquidAccounts.map((a) => a.name).join(', ')
                    : 'Cuentas USD'}
                  )
                </span>
                <div className={styles.cardValueAmber}>
                  {formatCurrencyUSD(totalExpensesUsdOnly)}
                </div>
                <div className={styles.cardHintSlate}>
                  ≈ {formatCurrencyCOP(totalExpensesUsdInCop)} COP a TRM · {expensesUsdTx.length}{' '}
                  {expensesUsdTx.length === 1 ? 'movimiento' : 'movimientos'}
                </div>
              </div>

              <div className={styles.savingsCardCop}>
                <span className={styles.cardLabel}>Gastos Totales Consolidados (COP + USD)</span>
                <div className={styles.cardValueCyanLight}>
                  {formatCurrencyCOP(totalExpensesYear)}
                </div>
                <div className={styles.cardHintMuted}>
                  Sumatoria: {formatCurrencyCOP(totalExpensesCopOnly)} +{' '}
                  {formatCurrencyUSD(totalExpensesUsdOnly)} (a TRM)
                </div>
              </div>
            </div>

            {selectedCategory && selectedSubcategory ? (
              <>
                <div className={styles.taxonomyBanner}>
                  <div className={styles.bannerHeaderLeft}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubcategoryName(null);
                        setConfirmDeleteTxId(null);
                        setDeleteError(null);
                      }}
                      className={styles.backBtn}
                    >
                      ← Volver a Subcategorías de {selectedCategory.name}
                    </button>
                    <div>
                      <h3 className={styles.taxonomyTitle}>
                        {selectedCategory.name} · {selectedSubcategory.name} (
                        {subcategoryTransactions.length}{' '}
                        {subcategoryTransactions.length === 1 ? 'movimiento' : 'movimientos'})
                      </h3>
                      <p className={styles.taxonomySubtitle}>
                        Total en {selectedSubcategory.name}:{' '}
                        <strong>{formatCurrencyCOP(selectedSubcategory.amount)}</strong> (
                        {selectedSubcategory.percentage}% de {selectedCategory.name} en{' '}
                        {periodLabel})
                      </p>
                    </div>
                  </div>
                  <div>
                    <span className={styles.taxonomyBadge}>
                      {formatCurrencyCOP(selectedSubcategory.amount)}
                    </span>
                  </div>
                </div>

                {subcategoryTransactions.length === 0 ? (
                  <div className={styles.stateCard}>
                    No hay movimientos registrados en esta subcategoría para {periodLabel}.
                  </div>
                ) : (
                  <div className={styles.tableWrapper}>
                    <table className={styles.table}>
                      <thead className={styles.tableHead}>
                        <tr>
                          <th className={styles.th}>Fecha</th>
                          <th className={styles.th}>Descripción</th>
                          <th className={styles.th}>Cuenta</th>
                          <th className={styles.thRight}>Monto</th>
                          <th className={styles.thRight}>Acción</th>
                        </tr>
                      </thead>
                      <tbody className={styles.tableBody}>
                        {subcategoryTransactions.map((tx) => {
                          const txAmount = Number(tx.amount || 0);
                          const isConfirming = confirmDeleteTxId === tx.id;
                          const isDeleting = deletingTxId === tx.id;
                          const accountLabel = tx.destination_account_name
                            ? `${tx.account_name} → ${tx.destination_account_name}`
                            : tx.account_name;

                          return (
                            <tr key={tx.id} className={styles.tr}>
                              <td className={styles.tdDate}>{tx.date}</td>
                              <td className={styles.tdMonth}>
                                {tx.description || selectedSubcategory.name}
                              </td>
                              <td className={styles.tdAccount}>{accountLabel}</td>
                              <td className={styles.tdExpense}>
                                -{formatCurrencyCOP(txAmount)}
                              </td>
                              <td className={styles.tdAction}>
                                {isConfirming ? (
                                  <div className={styles.confirmActionGroup}>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => handleDeleteTransaction(tx.id)}
                                      className={styles.confirmDeleteBtn}
                                    >
                                      {isDeleting ? 'Eliminando...' : 'Confirmar'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => setConfirmDeleteTxId(null)}
                                      className={styles.cancelDeleteBtn}
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <div className={styles.actionBtnGroup}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTransaction(tx);
                                        setTxInitialDraft(null);
                                        setIsTxModalOpen(true);
                                      }}
                                      className={styles.editTxBtn}
                                      title="Editar movimiento y ajustar saldo en cuenta"
                                    >
                                      <Pencil className={styles.deleteIcon} />
                                      <span>Editar</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTxId(tx.id)}
                                      className={styles.deleteTxBtn}
                                      title="Eliminar movimiento y revertir saldo en cuenta"
                                    >
                                      <Trash2 className={styles.deleteIcon} />
                                      <span>Eliminar</span>
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : selectedCategory ? (
              <>
                <div className={styles.taxonomyBanner}>
                  <div className={styles.bannerHeaderLeft}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(null);
                        setSelectedSubcategoryName(null);
                        setConfirmDeleteTxId(null);
                        setDeleteError(null);
                      }}
                      className={styles.backBtn}
                    >
                      ← Volver a Categorías
                    </button>
                    <div>
                      <h3 className={styles.taxonomyTitle}>
                        {selectedCategory.name} ({selectedCategory.subcategories.length}{' '}
                        Subcategorías)
                      </h3>
                      <p className={styles.taxonomySubtitle}>
                        Haz clic en una subcategoría para ver o eliminar sus movimientos · Total:{' '}
                        <strong>{formatCurrencyCOP(selectedCategory.amount)}</strong> (
                        {selectedCategory.percentage}% en {periodLabel})
                      </p>
                    </div>
                  </div>
                  <div>
                    <span className={styles.taxonomyBadge}>
                      {formatCurrencyCOP(selectedCategory.amount)}
                    </span>
                  </div>
                </div>

                <div className={styles.taxonomyGrid}>
                  {selectedCategory.subcategories.map((sub) => (
                    <button
                      key={sub.name}
                      type="button"
                      onClick={() => {
                        setSelectedSubcategoryName(sub.name);
                        setConfirmDeleteTxId(null);
                        setDeleteError(null);
                      }}
                      className={styles.subcategoryCardBtn}
                    >
                      <div className={styles.subcategoryTopRow}>
                        <div className={styles.categoryLeft}>
                          <span
                            className={styles.categoryDot}
                            style={{ backgroundColor: selectedCategory.color }}
                          />
                          <div>
                            <div className={styles.categoryName}>{sub.name}</div>
                            <div className={styles.categorySubcount}>
                              {sub.transactionsCount}{' '}
                              {sub.transactionsCount === 1 ? 'movimiento' : 'movimientos'} · Ver
                              registros →
                            </div>
                          </div>
                        </div>

                        <div className={styles.categoryRight}>
                          <div className={styles.categoryAmount}>
                            {formatCurrencyCOP(sub.amount)}
                          </div>
                          <div
                            className={styles.categoryPercent}
                            style={{ color: selectedCategory.color }}
                          >
                            {sub.percentage}%
                          </div>
                        </div>
                      </div>

                      <div className={styles.progressTrack}>
                        <div
                          className={styles.progressFillCyan}
                          style={{
                            width: `${Math.max(0, Math.min(100, sub.percentage))}%`,
                            backgroundColor: selectedCategory.color,
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className={styles.taxonomyBanner}>
                  <div>
                    <h3 className={styles.taxonomyTitle}>
                      Taxonomía Completa & Análisis ({totalSubcategoriesCount} Subcategorías)
                    </h3>
                    <p className={styles.taxonomySubtitle}>
                      Haz clic en cualquier categoría para ver el desglose detallado de sus
                      subcategorías ({periodLabel}).
                    </p>
                  </div>
                  <div>
                    <span className={styles.taxonomyBadge}>
                      {spendingCategories.length} Categorías Activas
                    </span>
                  </div>
                </div>

                <div className={styles.taxonomyGrid}>
                  {spendingCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setSelectedSubcategoryName(null);
                        setConfirmDeleteTxId(null);
                        setDeleteError(null);
                      }}
                      className={styles.categoryCardBtn}
                    >
                      <div className={styles.categoryLeft}>
                        <span
                          className={styles.categoryDot}
                          style={{ backgroundColor: cat.color }}
                        />
                        <div>
                          <div className={styles.categoryName}>{cat.name}</div>
                          <div className={styles.categorySubcount}>
                            {cat.subcategoriesCount} subcategoría(s) · Ver detalle →
                          </div>
                        </div>
                      </div>

                      <div className={styles.categoryRight}>
                        <div className={styles.categoryAmount}>{formatCurrencyCOP(cat.amount)}</div>
                        <div className={styles.categoryPercent} style={{ color: cat.color }}>
                          {cat.percentage}%
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* REGISTRO MENSUAL TAB */}
        {!isLoading && !error && activeTab === 'mensual' && (
          <div className={styles.tabContent}>
            {deleteError && (
              <div className={styles.errorCard}>
                <span>{deleteError}</span>
              </div>
            )}

            {selectedFlowMonth ? (
              <>
                <div className={styles.taxonomyBanner}>
                  <div className={styles.bannerHeaderLeft}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFlowMonth(null);
                        resetFlowTxFilters();
                        setConfirmDeleteTxId(null);
                        setDeleteError(null);
                      }}
                      className={styles.backBtn}
                    >
                      ← Volver a Registro Mensual
                    </button>
                    <div>
                      <h3 className={styles.taxonomyTitle}>
                        Movimientos de{' '}
                        {selectedMonthFlowSummary?.month || formatMonthLabel(selectedFlowMonth)} (
                        {selectedMonthTransactions.length}{' '}
                        {selectedMonthTransactions.length === 1 ? 'registro' : 'registros'})
                      </h3>
                      {selectedMonthFlowSummary && (
                        <p className={styles.taxonomySubtitle}>
                          Ingresos:{' '}
                          <strong className={styles.monoEmerald}>
                            {formatCurrencyCOP(selectedMonthFlowSummary.ingresos)}
                          </strong>{' '}
                          · Gastos:{' '}
                          <strong className={styles.monoRose}>
                            {formatCurrencyCOP(selectedMonthFlowSummary.gastos)}
                          </strong>{' '}
                          · Superávit:{' '}
                          <strong className={styles.monoCyan}>
                            {formatCurrencyCOP(selectedMonthFlowSummary.balanceMes)}
                          </strong>{' '}
                          · Ahorro enviado:{' '}
                          <strong className={styles.monoEmerald}>
                            {formatCurrencyCOP(selectedMonthFlowSummary.ahorroMes)}
                          </strong>{' '}
                          · Remanente libre:{' '}
                          <strong
                            className={
                              selectedMonthFlowSummary.remanenteLibre >= 0
                                ? styles.monoEmerald
                                : styles.monoRose
                            }
                          >
                            {selectedMonthFlowSummary.remanenteLibre >= 0 ? '+' : ''}
                            {formatCurrencyCOP(selectedMonthFlowSummary.remanenteLibre)}
                          </strong>
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className={styles.taxonomyBadge}>
                      {selectedMonthFlowSummary?.rangeLabel || formatMonthLabel(selectedFlowMonth)}
                    </span>
                  </div>
                </div>

                {selectedMonthTransactions.length === 0 ? (
                  <div className={styles.stateCard}>
                    No hay movimientos registrados en{' '}
                    {selectedMonthFlowSummary?.month || formatMonthLabel(selectedFlowMonth)}.
                  </div>
                ) : (
                  <>
                    <div className={styles.flowFilterBar}>
                      <div className={styles.flowFilterInputs}>
                        <div className={styles.flowSearchWrap}>
                          <Search className={styles.flowSearchIcon} aria-hidden="true" />
                          <input
                            type="text"
                            value={flowTxSearchQuery}
                            onChange={(e) => setFlowTxSearchQuery(e.target.value)}
                            placeholder="Buscar por descripción, categoría, cuenta, fecha o monto (ej. uber, 25000, Nu)..."
                            aria-label="Buscar movimientos del período"
                            className={styles.flowSearchInput}
                          />
                          {flowTxSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setFlowTxSearchQuery('')}
                              aria-label="Limpiar búsqueda"
                              className={styles.flowSearchClearBtn}
                            >
                              <X style={{ width: '0.85rem', height: '0.85rem' }} />
                            </button>
                          )}
                        </div>

                        <select
                          aria-label="Filtrar por tipo de movimiento"
                          value={flowTxTypeFilter}
                          onChange={(e) => setFlowTxTypeFilter(e.target.value)}
                          className={styles.flowCutoffSelect}
                        >
                          <option value="ALL">Todos los tipos</option>
                          <option value="GASTO">Gastos</option>
                          <option value="INGRESO">Ingresos</option>
                          <option value="AHORRO_INVERSION">Ahorro / Inversión</option>
                          <option value="TRANSFERENCIA">Transferencias</option>
                        </select>

                        <select
                          aria-label="Filtrar por cuenta"
                          value={flowTxAccountFilter}
                          onChange={(e) => setFlowTxAccountFilter(e.target.value)}
                          className={styles.flowCutoffSelect}
                        >
                          <option value="ALL">Todas las cuentas</option>
                          {selectedMonthAccountOptions.map((accName) => (
                            <option key={accName} value={accName}>
                              {accName}
                            </option>
                          ))}
                        </select>
                      </div>

                      {hasActiveFlowTxFilter && (
                        <div className={styles.flowFilterMeta}>
                          <span>
                            Mostrando{' '}
                            <strong className={styles.monoCyan}>
                              {filteredSelectedMonthTransactions.length}
                            </strong>{' '}
                            de {selectedMonthTransactions.length} · Suma:{' '}
                            <strong className={styles.monoEmerald}>
                              {formatCurrencyCOP(filteredFlowTxTotalCop)}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={resetFlowTxFilters}
                            className={styles.flowFilterResetBtn}
                          >
                            Limpiar filtros
                          </button>
                        </div>
                      )}
                    </div>

                    {filteredSelectedMonthTransactions.length === 0 ? (
                      <div className={styles.stateCard}>
                        No se encontraron movimientos que coincidan con tu búsqueda en{' '}
                        {selectedMonthFlowSummary?.month || formatMonthLabel(selectedFlowMonth)}.
                      </div>
                    ) : (
                      <div className={styles.tableWrapper}>
                        <table className={styles.table}>
                          <thead className={styles.tableHead}>
                            <tr>
                              <th className={styles.th}>Fecha</th>
                              <th className={styles.th}>Descripción</th>
                              <th className={styles.th}>Categoría / Subcategoría</th>
                              <th className={styles.th}>Tipo</th>
                              <th className={styles.th}>Cuenta</th>
                              <th className={styles.thRight}>Monto</th>
                              <th className={styles.thRight}>Acción</th>
                            </tr>
                          </thead>
                          <tbody className={styles.tableBody}>
                            {filteredSelectedMonthTransactions.map((tx) => {
                          const txAmount = Number(tx.amount || 0);
                          const isInflow =
                            tx.category_type === 'INGRESO_FIJO' ||
                            tx.category_type === 'INGRESO_VARIABLE';
                          const isConfirming = confirmDeleteTxId === tx.id;
                          const isDeleting = deletingTxId === tx.id;
                          const accountLabel = tx.destination_account_name
                            ? `${tx.account_name} → ${tx.destination_account_name}`
                            : tx.account_name;

                          return (
                            <tr key={tx.id} className={styles.tr}>
                              <td className={styles.tdDate}>{tx.date}</td>
                              <td className={styles.tdMonth}>
                                {tx.description || tx.sub_category_name}
                              </td>
                              <td className={styles.tdCategory}>
                                <span className={styles.txCategoryMain}>{tx.category_name}</span>
                                <span className={styles.txSubcategoryMuted}>
                                  {' '}
                                  · {tx.sub_category_name}
                                </span>
                              </td>
                              <td className={styles.tdType}>
                                <span
                                  className={
                                    isInflow
                                      ? styles.txTypeBadgeEmerald
                                      : tx.category_type === 'GASTO'
                                        ? styles.txTypeBadgeRose
                                        : styles.txTypeBadgeCyan
                                  }
                                >
                                  {formatCategoryTypeLabel(tx.category_type)}
                                </span>
                              </td>
                              <td className={styles.tdAccount}>{accountLabel}</td>
                              <td
                                className={
                                  isInflow
                                    ? styles.tdIncome
                                    : tx.category_type === 'GASTO'
                                      ? styles.tdExpense
                                      : styles.tdAccumulated
                                }
                              >
                                {isInflow ? '+' : '-'}
                                {tx.currency === 'USD'
                                  ? formatCurrencyUSD(txAmount)
                                  : formatCurrencyCOP(txAmount)}
                              </td>
                              <td className={styles.tdAction}>
                                {isConfirming ? (
                                  <div className={styles.confirmActionGroup}>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => handleDeleteTransaction(tx.id)}
                                      className={styles.confirmDeleteBtn}
                                    >
                                      {isDeleting ? 'Eliminando...' : 'Confirmar'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => setConfirmDeleteTxId(null)}
                                      className={styles.cancelDeleteBtn}
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <div className={styles.actionBtnGroup}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTransaction(tx);
                                        setTxInitialDraft(null);
                                        setIsTxModalOpen(true);
                                      }}
                                      className={styles.editTxBtn}
                                      title="Editar movimiento y ajustar saldo en cuenta"
                                    >
                                      <Pencil className={styles.deleteIcon} />
                                      <span>Editar</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTxId(tx.id)}
                                      className={styles.deleteTxBtn}
                                      title="Eliminar movimiento y revertir saldo en cuenta"
                                    >
                                      <Trash2 className={styles.deleteIcon} />
                                      <span>Eliminar</span>
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <div className={styles.monthlyBanner}>
                  <div>
                    <h3 className={styles.taxonomyTitle}>
                      {flowViewMode === 'paycycle'
                        ? 'Registro de Flujo de Caja por Ciclo de Pago'
                        : 'Registro Mensual de Flujo de Caja'}
                    </h3>
                    <p className={styles.taxonomySubtitle}>
                      {flowViewMode === 'paycycle'
                        ? isUsingAutoSalaryCycles
                          ? `Agrupado automáticamente según tus fechas reales de salario (${detectedSalaryDates.length} pagos detectados). Haz clic en un ciclo para ver sus movimientos.`
                          : payCycleCutoff === 'auto'
                            ? `No se detectaron pagos de salario; usando corte fijo día ${effectiveFixedCutoffDay}. Haz clic en un ciclo para ver sus movimientos.`
                            : `Corte fijo del día ${effectiveFixedCutoffDay} al día ${
                                effectiveFixedCutoffDay === 1 ? 'fin de mes' : effectiveFixedCutoffDay - 1
                              } del mes siguiente. Haz clic en un ciclo para ver sus movimientos.`
                        : 'Agrupado por mes calendario (1 al último día del mes). Haz clic en cualquier mes para ver y administrar sus movimientos.'}
                    </p>
                  </div>

                  <div className={styles.flowControlsGroup}>
                    <div
                      className={styles.flowToggleTrack}
                      role="group"
                      aria-label="Modo de agrupación de flujo de caja"
                    >
                      <button
                        type="button"
                        aria-pressed={flowViewMode === 'calendar'}
                        onClick={() => handleFlowViewModeChange('calendar')}
                        className={`${styles.flowToggleBtn} ${
                          flowViewMode === 'calendar' ? styles.flowToggleBtnActive : ''
                        }`}
                      >
                        Mes Calendario
                      </button>
                      <button
                        type="button"
                        aria-pressed={flowViewMode === 'paycycle'}
                        onClick={() => handleFlowViewModeChange('paycycle')}
                        className={`${styles.flowToggleBtn} ${
                          flowViewMode === 'paycycle' ? styles.flowToggleBtnActive : ''
                        }`}
                      >
                        Ciclo de Pago
                      </button>
                    </div>

                    {flowViewMode === 'paycycle' && (
                      <select
                        aria-label="Regla de corte del ciclo de pago"
                        value={String(payCycleCutoff)}
                        onChange={(e) => handlePayCycleCutoffChange(e.target.value)}
                        className={styles.flowCutoffSelect}
                      >
                        <option value="auto">Corte: Fecha de Salario (auto)</option>
                        {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                          <option key={day} value={String(day)}>
                            Corte: Día {day}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                <div className={styles.tableWrapper}>
                  <table className={styles.table}>
                    <thead className={styles.tableHead}>
                      <tr>
                        <th className={styles.th}>
                          {flowViewMode === 'paycycle' ? 'Ciclo' : 'Mes'}
                        </th>
                        <th className={styles.thRight}>Ingresos</th>
                        <th className={styles.thRight}>Gastos</th>
                        <th
                          className={styles.thRight}
                          title="Ingresos menos Gastos (antes de traspasos a ahorro)"
                        >
                          Superávit (Ing − Gas)
                        </th>
                        <th className={styles.thRight}>Tasa Ahorro</th>
                        <th
                          className={styles.thRight}
                          title="Traspasos etiquetados como Ahorro o Inversión (+ ingresos directos en cuentas de ahorro)"
                        >
                          Ahorro Enviado
                        </th>
                        <th
                          className={styles.thRight}
                          title="Superávit menos Ahorro Enviado (positivo = quedó en cuentas; negativo = ahorraste excedente de un ciclo anterior)"
                        >
                          Remanente Libre
                        </th>
                        <th className={styles.thRight}>Balance Acumulado</th>
                      </tr>
                    </thead>
                    <tbody className={styles.tableBody}>
                      {monthlyCashFlow.map((row) => (
                        <tr
                          key={row.rawMonth}
                          onClick={() => {
                            setSelectedFlowMonth(row.rawMonth);
                            resetFlowTxFilters();
                            setConfirmDeleteTxId(null);
                            setDeleteError(null);
                          }}
                          className={styles.trClickable}
                        >
                          <td className={styles.tdMonthClickable}>
                            <span className={styles.periodTitleRow}>
                              <span>{row.month}</span>
                              {row.isCurrent && (
                                <span className={styles.periodBadgeActive}>En curso</span>
                              )}
                              {row.isPartial && (
                                <span className={styles.periodBadgePartial}>Parcial</span>
                              )}
                            </span>
                            <span className={styles.periodRangeMeta}>
                              {row.rangeLabel} · {row.transactions.length} mov.
                            </span>
                            <span className={styles.rowDrillHint}>Ver movimientos →</span>
                          </td>
                          <td className={styles.tdIncome}>{formatCurrencyCOP(row.ingresos)}</td>
                          <td className={styles.tdExpense}>{formatCurrencyCOP(row.gastos)}</td>
                          <td className={styles.tdBalance}>{formatCurrencyCOP(row.balanceMes)}</td>
                          <td className={styles.tdRate}>{`${row.tasaAhorro.toFixed(1)}%`}</td>
                          <td className={styles.tdSavings}>
                            <span>{formatCurrencyCOP(row.ahorroMes)}</span>
                            {row.directToSavings > 0 && (
                              <span
                                className={styles.tdSubHint}
                                title="Ingresos que entraron directo a una cuenta de ahorro (ej. reembolsos)"
                              >
                                +{formatCurrencyCOP(row.directToSavings)} directo
                              </span>
                            )}
                          </td>
                          <td
                            className={
                              row.remanenteLibre >= 0
                                ? styles.tdRemainderPos
                                : styles.tdRemainderNeg
                            }
                          >
                            {row.remanenteLibre >= 0 ? '+' : ''}
                            {formatCurrencyCOP(row.remanenteLibre)}
                          </td>
                          <td className={styles.tdAccumulated}>
                            {formatCurrencyCOP(row.balanceAcumulado)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {monthlyCashFlow.length > 0 && (
                      <tfoot className={styles.tableFoot}>
                        <tr>
                          <td className={styles.tdMonth}>Total acumulado</td>
                          <td className={styles.tdIncome}>
                            {formatCurrencyCOP(cashFlowTotals.ingresos)}
                          </td>
                          <td className={styles.tdExpense}>
                            {formatCurrencyCOP(cashFlowTotals.gastos)}
                          </td>
                          <td className={styles.tdBalance}>
                            {formatCurrencyCOP(cashFlowTotals.balanceMes)}
                          </td>
                          <td className={styles.tdRate}>
                            {`${cashFlowTotalSavingsRate.toFixed(1)}%`}
                          </td>
                          <td className={styles.tdSavings}>
                            <span>{formatCurrencyCOP(cashFlowTotals.ahorroMes)}</span>
                            {cashFlowTotals.directToSavings > 0 && (
                              <span className={styles.tdSubHint}>
                                +{formatCurrencyCOP(cashFlowTotals.directToSavings)} directo
                              </span>
                            )}
                          </td>
                          <td
                            className={
                              cashFlowTotals.remanenteLibre >= 0
                                ? styles.tdRemainderPos
                                : styles.tdRemainderNeg
                            }
                          >
                            {cashFlowTotals.remanenteLibre >= 0 ? '+' : ''}
                            {formatCurrencyCOP(cashFlowTotals.remanenteLibre)}
                          </td>
                          <td className={styles.tdAccumulated}>
                            {formatCurrencyCOP(cashFlowTotals.balanceMes)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
