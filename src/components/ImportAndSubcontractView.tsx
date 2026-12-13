import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Factory,
  Package,
  Plus,
  Printer,
  Scale,
  Ship,
  Trash2,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import {
  ImportCostAllocationMethod,
  ImportLandedCost,
  SalesOrder,
  SubcontractJob,
} from '../types/accounting';
import { calculateLandedCostAllocation } from '../lib/enterpriseAccounting';
import { getEffectiveExchangeRate } from '../lib/currency';
import { formatMoney, formatWeight, getTodayShamsi, toPersianDigits } from '../shared/format';
import { MoneyInput } from './ui/MoneyInput';
import { AnimatedTabPanel } from './ui/AnimatedTabPanel';
import {
  Button as GlisseButton,
  Combobox,
  Modal,
  Select,
} from 'glisse';
import { ScrollableSegmentedStrip } from './ui/ScrollableSegmentedStrip';
import { SmoothSwitch as Switch } from './ui/SmoothSwitch';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';

type CommercialTab = 'imports' | 'orders' | 'subcontract';

/** Renders a crisp deterministic Code-128-style vector barcode for yarn cartons & lot numbers */
const CartonBarcodeSvg: React.FC<{ value: string }> = ({ value }) => {
  const bars = useMemo(() => {
    const out: { x: number; w: number }[] = [];
    let x = 4;
    const text = value || 'ATLASRIS-LOT';
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const pattern = [(code % 3) + 1, ((code >> 2) % 2) + 1, ((code >> 4) % 3) + 1, 1];
      for (let b = 0; b < pattern.length; b++) {
        if (b % 2 === 0) out.push({ x, w: pattern[b] * 1.4 });
        x += pattern[b] * 1.8;
      }
    }
    return { out, totalWidth: Math.max(160, x + 4) };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${bars.totalWidth} 44`}
      className="w-full h-11 text-slate-900"
      role="img"
      aria-label={`بارکد ${value}`}
    >
      <rect x="0" y="0" width={bars.totalWidth} height="44" fill="#ffffff" />
      {bars.out.map((bar, idx) => (
        <rect key={idx} x={bar.x} y="3" width={bar.w} height="38" fill="currentColor" />
      ))}
    </svg>
  );
};

export const ImportAndSubcontractView: React.FC<{
  initialIntent?: string;
  clearIntent?: () => void;
}> = ({ initialIntent, clearIntent }) => {
  const {
    profile,
    parties,
    products,
    accounts,
    currencies,
    exchangeRates,
    importDossiers,
    salesOrders,
    subcontractJobs,
    addImportDossier,
    clearImportDossier,
    addSalesOrder,
    dispatchSalesOrder,
    invoiceSalesOrder,
    addSubcontractJob,
    completeSubcontractJob,
    showToast,
  } = useAccounting();

  const [tab, setTab] = useState<CommercialTab>('imports');
  const unit = profile.currencyUnit;

  // Holoo-style Modal States
  const [showImportModal, setShowImportModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [dispatchingOrder, setDispatchingOrder] = useState<SalesOrder | null>(null);
  const [barcodeOrder, setBarcodeOrder] = useState<SalesOrder | null>(null);
  const [showSubModal, setShowSubModal] = useState(false);
  const [completingSub, setCompletingSub] = useState<SubcontractJob | null>(null);
  const [isSubmittingCommercial, setIsSubmittingCommercial] = useState(false);

  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent === 'imports') setTab('imports');
    else if (initialIntent === 'orders' || initialIntent === 'dispatch') setTab('orders');
    else if (initialIntent === 'subcontract' || initialIntent === 'dyeing') setTab('subcontract');
    clearIntent?.();
  }, [initialIntent, clearIntent]);

  useEffect(() => {
    if (!barcodeOrder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setBarcodeOrder(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [barcodeOrder]);

  const foreignCurrencies = useMemo(
    () => currencies.filter((c) => !c.isBase && c.active),
    [currencies]
  );

  // ---------------- IMPORT DOSSIER MODAL FORM STATE (no pre-filled samples) ----------------
  const [impNumber, setImpNumber] = useState('');
  const [impProforma, setImpProforma] = useState('');
  const [impCotage, setImpCotage] = useState('');
  const [impSupplierId, setImpSupplierId] = useState(() => parties.find((p) => p.partyType !== 'customer')?.id || parties[0]?.id || '');
  const impOrigin = '';
  const impWarehouse = '';
  const impDate = getTodayShamsi();
  const [impCurrency, setImpCurrency] = useState('USD');
  const [impRate, setImpRate] = useState<number>(0);
  const [impMethod, setImpMethod] = useState<ImportCostAllocationMethod>('weight');
  const [impItems, setImpItems] = useState(() => [
    {
      productId: products[0]?.id || '',
      lotNumber: '',
      weightKg: 0,
      cartonCount: 0,
      foreignUnitPrice: 0,
    },
  ]);
  const [impCosts, setImpCosts] = useState<ImportLandedCost[]>([
    { id: 'c1', title: '', amountIrr: 0, accountCode: '10201' },
  ]);

  const liveImportPreview = useMemo(() => {
    const mapped = impItems.map((it) => {
      const p = products.find((pr) => pr.id === it.productId);
      return {
        productId: it.productId,
        sku: p?.sku || 'YN-IMP',
        productName: p?.name || 'کالای وارداتی',
        lotNumber: it.lotNumber,
        weightKg: Number(it.weightKg) || 0,
        cartonCount: Number(it.cartonCount) || 0,
        foreignUnitPrice: Number(it.foreignUnitPrice) || 0,
      };
    });
    return calculateLandedCostAllocation(mapped, impCosts, impRate, impMethod);
  }, [impItems, impCosts, impRate, impMethod, products]);

  const handleSaveImportDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingCommercial) return;
    const supplier = parties.find((p) => p.id === impSupplierId);
    if (!supplier || liveImportPreview.computedItems.length === 0) {
      showToast('لطفاً تأمین‌کننده و حداقل یک ردیف نخ وارداتی را انتخاب کنید.');
      return;
    }
    if (impRate <= 0) {
      showToast('لطفاً نرخ تسعیر ارز به ریال را وارد کنید.');
      return;
    }
    setIsSubmittingCommercial(true);
    try {
      await addImportDossier({
        dossierNumber: impNumber.trim() || `IMP-${profile.fiscalYear}-00${importDossiers.length + 1}`,
        proformaNumber: impProforma.trim(),
        cotageNumber: impCotage.trim(),
        supplierId: supplier.id,
        supplierName: supplier.name,
        originCountry: impOrigin.trim(),
        warehouse: impWarehouse.trim(),
        date: impDate,
        currencyCode: impCurrency,
        exchangeRate: impRate,
        allocationMethod: impMethod,
        status: 'customs',
        items: liveImportPreview.computedItems,
        costs: impCosts.filter((c) => c.amountIrr > 0),
        totalForeignAmount: liveImportPreview.totalForeignAmount,
        totalFobIrr: liveImportPreview.totalFobIrr,
        totalLandedCostsIrr: liveImportPreview.totalLandedCostsIrr,
        totalRecoverableVatIrr: liveImportPreview.totalRecoverableVatIrr,
        grandTotalLandedIrr: liveImportPreview.grandTotalLandedIrr,
      });
      setShowImportModal(false);
    } finally {
      setIsSubmittingCommercial(false);
    }
  };

  // ---------------- SALES ORDER & WEIGHBRIDGE DISPATCH STATE ----------------
  const [ordPartyId, setOrdPartyId] = useState(() => parties.find((p) => p.partyType === 'customer')?.id || parties[0]?.id || '');
  const [ordProductId, setOrdProductId] = useState(() => products[0]?.id || '');
  const [ordCartons, setOrdCartons] = useState(0);
  const [ordWeightKg, setOrdWeightKg] = useState(0);
  const [ordUnitPrice, setOrdUnitPrice] = useState(0);
  const [ordNotes, setOrdNotes] = useState('');

  const [dispDate, setDispDate] = useState(() => getTodayShamsi());
  const [dispDriver, setDispDriver] = useState('');
  const [dispPlate, setDispPlate] = useState('');
  const [dispItems, setDispItems] = useState<SalesOrder['items']>([]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingCommercial) return;
    const party = parties.find((p) => p.id === ordPartyId);
    const prod = products.find((p) => p.id === ordProductId);
    if (!party || !prod) return;
    if (ordWeightKg <= 0) {
      showToast('لطفاً وزن سفارش (کیلوگرم) را وارد کنید.');
      return;
    }
    setIsSubmittingCommercial(true);
    try {
      await addSalesOrder({
        orderNumber: `ORD-${profile.fiscalYear}-${101 + salesOrders.length}`,
        date: getTodayShamsi(),
        partyId: party.id,
        partyName: party.name,
        warehouse: prod.warehouse || 'انبار مرکزی شادآباد',
        status: 'ordered',
        items: [
          {
            productId: prod.id,
            sku: prod.sku,
            productName: prod.name,
            lotNumber: prod.lotNumber,
            orderedWeightKg: Number(ordWeightKg) || 0,
            orderedCartons: Number(ordCartons) || 0,
            actualWeighedKg: Number(ordWeightKg) || 0,
            actualCartons: Number(ordCartons) || 0,
            unitPriceIrr: Math.round(Number(ordUnitPrice) || prod.sellPrice),
          },
        ],
        notes: ordNotes.trim() || undefined,
      });
      setShowOrderModal(false);
      setOrdCartons(0);
      setOrdWeightKg(0);
      setOrdUnitPrice(0);
    } finally {
      setIsSubmittingCommercial(false);
    }
    setOrdNotes('');
  };

  // ---------------- DYEING / WEAVING SUBCONTRACT STATE ----------------
  const [subContractorId, setSubContractorId] = useState(() => parties.find((p) => p.partyType !== 'customer')?.id || parties[0]?.id || '');
  const [subProcess, setSubProcess] = useState<'dyeing' | 'weaving' | 'twisting'>('dyeing');
  const [subRawProductId, setSubRawProductId] = useState(() => products[0]?.id || '');
  const [subSentKg, setSubSentKg] = useState(0);
  const [subLossPct, setSubLossPct] = useState(0);
  const [subFeePerKg, setSubFeePerKg] = useState(0);
  const [subFinishedName, setSubFinishedName] = useState('');
  const [subFinishedLot, setSubFinishedLot] = useState('');

  const [compReturnedKg, setCompReturnedKg] = useState(0);
  const [compDate, setCompDate] = useState(() => getTodayShamsi());
  const [compLot, setCompLot] = useState('');
  const [compIncludeVat, setCompIncludeVat] = useState(false);

  const handleCreateSubcontract = async (e: React.FormEvent) => {
    e.preventDefault();
    const contractor = parties.find((p) => p.id === subContractorId);
    const rawProd = products.find((p) => p.id === subRawProductId);
    if (!contractor || !rawProd) return;
    if (subSentKg <= 0) {
      showToast('لطفاً وزن نخ خام ارسالی (کیلوگرم) را وارد کنید.');
      return;
    }
    const expectedReturned = Number((subSentKg * (1 - subLossPct / 100)).toFixed(2));
    const totalFee = Math.round(expectedReturned * subFeePerKg);
    const estUnitCost =
      expectedReturned > 0
        ? Math.round((subSentKg * rawProd.buyPrice + totalFee) / expectedReturned)
        : rawProd.buyPrice;

    await addSubcontractJob({
      jobNumber: `SUB-${profile.fiscalYear}-${String(subcontractJobs.length + 1).padStart(2, '0')}`,
      date: getTodayShamsi(),
      contractorPartyId: contractor.id,
      contractorName: contractor.name,
      processType: subProcess,
      rawProductId: rawProd.id,
      rawProductName: rawProd.name,
      sentWeightKg: subSentKg,
      rawUnitCostIrr: rawProd.buyPrice,
      expectedLossPct: subLossPct,
      returnedWeightKg: expectedReturned,
      finishedProductId: rawProd.id,
      finishedProductName: subFinishedName.trim() || `${rawProd.name} (تکمیل‌شده)`,
      finishedLotNumber: subFinishedLot.trim() || `LOT-${Date.now().toString().slice(-4)}`,
      serviceFeePerKgIrr: subFeePerKg,
      totalServiceFeeIrr: totalFee,
      finishedUnitCostIrr: estUnitCost,
      status: 'sent',
    });
    setShowSubModal(false);
    setSubSentKg(0);
    setSubLossPct(0);
    setSubFeePerKg(0);
    setSubFinishedName('');
    setSubFinishedLot('');
  };

  return (
    <div className="space-y-6 spatial-import-subcontract-view" dir="rtl">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#141C27] dark:text-[#F8FAFC] tracking-tight">
            بازرگانی واردات نخ، حواله باسکول و پیمانکاری رنگرزی
          </h1>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1">
            سرشکن بهای تمام‌شده ترخیص (Landed Cost) · چرخه سفارش ← باسکول ← فاکتور · بارکد کارتن و لات · کارمزدی رنگرزی
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'imports' && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>پرونده واردات جدید</span>
            </button>
          )}
          {tab === 'orders' && (
            <button
              type="button"
              onClick={() => setShowOrderModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت سفارش مشتری جدید</span>
            </button>
          )}
          {tab === 'subcontract' && (
            <button
              type="button"
              onClick={() => setShowSubModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ارسال نخ به رنگرزی/بافندگی</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <ScrollableSegmentedStrip
        size="sm"
        tabWidth="220px"
        centerWhenFits={false}
        aria-label="بخش‌های واردات، باسکول و پیمانکاری"
        value={tab}
        onValueChange={(v) => setTab(v as CommercialTab)}
        items={[
            {
              value: 'subcontract',
              label: (
                <span dir="rtl" className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Factory className="w-3.5 h-3.5" />
                  <span>پیمانکاری رنگرزی و بافندگی ({toPersianDigits(subcontractJobs.length)})</span>
                </span>
              ),
            },
            {
              value: 'orders',
              label: (
                <span dir="rtl" className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Scale className="w-3.5 h-3.5" />
                  <span>سفارش، حواله باسکول و بارکد ({toPersianDigits(salesOrders.length)})</span>
                </span>
              ),
            },
            {
              value: 'imports',
              label: (
                <span dir="rtl" className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Ship className="w-3.5 h-3.5" />
                  <span>پرونده واردات و ترخیص ({toPersianDigits(importDossiers.length)})</span>
                </span>
              ),
            },
          ]}
        />

      <AnimatedTabPanel
        tabKey={tab}
        tabOrder={['imports', 'orders', 'subcontract']}
        className="space-y-4"
      >
      {/* TAB 1: IMPORT DOSSIERS & LANDED COST */}
      {tab === 'imports' && (
        <div className="space-y-4">
          {importDossiers.map((dos) => (
            <div
              key={dos.id}
              className="glass-panel rounded-[24px] overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                    <span className="font-code text-[#00668A] dark:text-[#67E8F9]">{dos.dossierNumber}</span>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span>پروفرما {dos.proformaNumber}</span>
                    {dos.cotageNumber && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="font-code text-xs text-slate-600 dark:text-[#94A3B8]">کوتاژ: {toPersianDigits(dos.cotageNumber)}</span>
                      </>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1 flex flex-wrap items-center gap-2">
                    <span>{dos.supplierName}</span>
                    <span aria-hidden="true">·</span>
                    <span>مبدأ: {dos.originCountry}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-code tabular-nums">
                      ارز: {dos.currencyCode} (نرخ {formatMoney(dos.exchangeRate, unit)})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      روش سرشکن: {dos.allocationMethod === 'weight' ? 'بر اساس وزن (کیلوگرم)' : 'بر اساس ارزش ارزی'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-semibold ${
                      dos.status === 'cleared'
                        ? 'text-emerald-700 dark:text-[#34D399]'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {dos.status === 'cleared' ? 'ترخیص و وارد انبار شده' : 'در حال ترخیص گمرکی'}
                  </span>
                  {dos.status !== 'cleared' && (
                    <button
                      type="button"
                      onClick={() => clearImportDossier(dos.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>ترخیص، ورود به انبار و صدور سند بهای تمام‌شده</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-5 grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Allocated Items */}
                <div className="xl:col-span-8 overflow-x-auto">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    اقلام نخ وارداتی و بهای تمام‌شده هر کیلوگرم پس از سرشکن
                  </div>
                  <table className="w-full min-w-[820px] text-right text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/80 dark:bg-[#0B131E]/85 text-slate-600 dark:text-[#94A3B8]">
                        <th className="py-2.5 px-2.5">شرح نخ و لات</th>
                        <th className="py-2.5 px-2.5">وزن / کارتن</th>
                        <th className="py-2.5 px-2.5">نرخ ارزی ({dos.currencyCode})</th>
                        <th className="py-2.5 px-2.5">سهم هزینه‌های ترخیص</th>
                        <th className="py-2.5 px-2.5 text-left">بهای تمام‌شده هر کیلو</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                      {dos.items.map((it, idx) => (
                        <tr key={idx} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.04] transition-colors">
                          <td className="py-2.5 px-2.5">
                            <div className="font-medium text-[#141C27] dark:text-[#F8FAFC]">{it.productName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] font-code">
                              {it.sku} · لات {it.lotNumber}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 font-code tabular-nums text-[#141C27] dark:text-[#F8FAFC]">
                            {formatWeight(it.weightKg)} کیلو · {toPersianDigits(it.cartonCount)} کارتن
                          </td>
                          <td className="py-2.5 px-2.5 font-code tabular-nums text-slate-700 dark:text-slate-200">
                            {toPersianDigits(it.foreignUnitPrice.toFixed(2))} (جمع {toPersianDigits(it.foreignTotal.toLocaleString('en-US'))})
                          </td>
                          <td className="py-2.5 px-2.5 font-code tabular-nums text-amber-700 dark:text-amber-400">
                            +{formatMoney(it.allocatedLandedCostIrr, unit)}
                          </td>
                          <td className="py-2.5 px-2.5 text-left font-code tabular-nums font-bold text-[#00668A] dark:text-[#67E8F9]">
                            {formatMoney(it.finalUnitCostIrr, unit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Landed Cost Breakdown */}
                <div className="xl:col-span-4 glass-subcard rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                    ریز هزینه‌های گمرکی و جانبی محموله
                  </div>
                  <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                    <div className="py-1.5 flex items-center justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">ارزش ارزی محموله (FOB/CIF)</span>
                      <span className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                        {formatMoney(dos.totalFobIrr, unit)}
                      </span>
                    </div>
                    {dos.costs.map((c) => (
                      <div key={c.id} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-slate-700 dark:text-slate-300 truncate">
                            {c.title}
                            {c.isRecoverableVat && (
                              <span className="text-[10px] text-indigo-700 dark:text-indigo-400 mr-1.5 font-semibold">
                                (اعتبار ۳۰۳۰۲)
                              </span>
                            )}
                          </div>
                          {c.partyName && (
                            <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] truncate">
                              طرف‌حساب: {c.partyName}
                            </div>
                          )}
                        </div>
                        <span className="font-code tabular-nums text-[#141C27] dark:text-[#F8FAFC] shrink-0">
                          {formatMoney(c.amountIrr, unit)}
                        </span>
                      </div>
                    ))}
                    {(dos.totalRecoverableVatIrr ?? 0) > 0 && (
                      <div className="py-1.5 flex items-center justify-between text-indigo-700 dark:text-indigo-400">
                        <span>مالیات قابل کسر گمرکی (معین ۳۰۳۰۲)</span>
                        <span className="font-code tabular-nums font-semibold">
                          {formatMoney(dos.totalRecoverableVatIrr ?? 0, unit)}
                        </span>
                      </div>
                    )}
                    <div className="pt-2.5 flex items-center justify-between font-bold text-[#141C27] dark:text-[#F8FAFC]">
                      <span>بهای تمام‌شده نهایی محموله (انبار ۱۰۵۰۱)</span>
                      <span className="font-code tabular-nums text-[#00668A] dark:text-[#67E8F9]">
                        {formatMoney(dos.grandTotalLandedIrr, unit)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: SALES ORDERS, WEIGHBRIDGE DISPATCH & CARTON BARCODES */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {salesOrders.map((ord) => {
            const totalOrdered = ord.items.reduce((s, i) => s + i.orderedWeightKg, 0);
            const totalWeighed = ord.items.reduce((s, i) => s + i.actualWeighedKg, 0);
            const scaleDiff = Number((totalWeighed - totalOrdered).toFixed(2));
            return (
              <div
                key={ord.id}
                className="glass-panel rounded-[24px] p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                      <span className="font-code text-[#00668A] dark:text-[#67E8F9]">{ord.orderNumber}</span>
                      {ord.dispatchNumber && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">←</span>
                          <span className="font-code text-emerald-700 dark:text-[#34D399]">حواله {ord.dispatchNumber}</span>
                        </>
                      )}
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                      <span>{ord.partyName}</span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1 flex flex-wrap items-center gap-2">
                      <span>انبار: {ord.warehouse}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-code tabular-nums">تاریخ سفارش: {toPersianDigits(ord.date)}</span>
                      {ord.driverName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>راننده: {ord.driverName} ({ord.plateNumber})</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          ord.status === 'invoiced'
                            ? 'text-emerald-700 dark:text-[#34D399]'
                            : ord.status === 'dispatched'
                              ? 'text-[#00668A] dark:text-[#67E8F9]'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {ord.status === 'invoiced'
                          ? 'تبدیل‌شده به فاکتور فروش نهایی'
                          : ord.status === 'dispatched'
                            ? 'توزین‌شده روی باسکول (آماده فاکتور)'
                            : 'در انتظار توزین و حواله خروج انبار'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBarcodeOrder(ord)}
                      className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#141C27] dark:text-[#F8FAFC] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>چاپ برچسب بارکد کارتن/لات</span>
                    </button>
                    {ord.status === 'ordered' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDispatchingOrder(ord);
                          setDispItems(ord.items.map((i) => ({ ...i })));
                        }}
                        className="glass-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#00668A] dark:text-[#67E8F9] border-cyan-500/30 dark:border-cyan-400/30 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Scale className="w-3.5 h-3.5" />
                        <span>ثبت وزن باسکول و حواله خروج</span>
                      </button>
                    )}
                    {ord.status !== 'invoiced' && (
                      <button
                        type="button"
                        onClick={() => invoiceSalesOrder(ord.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>تبدیل به فاکتور فروش نهایی</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto overscroll-x-contain [ -webkit-overflow-scrolling:touch ]">
                  <table className="w-full min-w-[820px] text-right text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/[0.10] bg-slate-100/80 dark:bg-[#0B131E]/85 text-slate-600 dark:text-[#94A3B8]">
                        <th className="py-2.5 px-2.5">شرح نخ و لات</th>
                        <th className="py-2.5 px-2.5">وزن و کارتن سفارشی</th>
                        <th className="py-2.5 px-2.5">وزن واقعی باسکول</th>
                        <th className="py-2.5 px-2.5">اختلاف باسکول</th>
                        <th className="py-2.5 px-2.5 text-left">مبلغ نهایی بر اساس باسکول</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                      {ord.items.map((it, i) => (
                        <tr key={i} className="hover:bg-sky-50/60 dark:hover:bg-white/[0.04] transition-colors">
                          <td className="py-2.5 px-2.5">
                            <span className="font-medium text-[#141C27] dark:text-[#F8FAFC]">{it.productName}</span>
                            {it.lotNumber && (
                              <span className="text-slate-500 dark:text-[#94A3B8] font-code mr-2">لات {it.lotNumber}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 font-code tabular-nums text-slate-700 dark:text-slate-200">
                            {formatWeight(it.orderedWeightKg)} کیلو · {toPersianDigits(it.orderedCartons)} کارتن
                          </td>
                          <td className="py-2.5 px-2.5 font-code tabular-nums font-bold text-[#141C27] dark:text-[#F8FAFC]">
                            {formatWeight(it.actualWeighedKg)} کیلو · {toPersianDigits(it.actualCartons)} کارتن
                          </td>
                          <td
                            className={`py-2.5 px-2.5 font-code tabular-nums font-semibold ${
                              scaleDiff === 0
                                ? 'text-slate-500 dark:text-[#94A3B8]'
                                : scaleDiff > 0
                                  ? 'text-emerald-700 dark:text-[#34D399]'
                                  : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {scaleDiff > 0 ? '+' : ''}
                            {formatWeight(scaleDiff)} کیلو
                          </td>
                          <td className="py-2.5 px-2.5 text-left font-code tabular-nums font-bold text-[#00668A] dark:text-[#67E8F9]">
                            {formatMoney(Math.round(it.actualWeighedKg * it.unitPriceIrr), unit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: DYEING / WEAVING SUBCONTRACTING */}
      {tab === 'subcontract' && (
        <div className="space-y-4">
          {subcontractJobs.map((job) => {
            const actualLossKg = Number((job.sentWeightKg - job.returnedWeightKg).toFixed(2));
            const actualLossPct =
              job.sentWeightKg > 0 ? Number(((actualLossKg / job.sentWeightKg) * 100).toFixed(2)) : 0;
            return (
              <div
                key={job.id}
                className="glass-panel rounded-[24px] p-5 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#141C27] dark:text-[#F8FAFC]">
                      <span className="font-code text-[#00668A] dark:text-[#67E8F9]">{job.jobNumber}</span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                      <span>
                        {job.processType === 'dyeing'
                          ? 'پیمانکاری رنگرزی نخ'
                          : job.processType === 'weaving'
                            ? 'پیمانکاری بافندگی'
                            : 'پیمانکاری دولاتابی و تکمیل'}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                      <span>{job.contractorName}</span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-[#94A3B8] mt-1 flex flex-wrap items-center gap-2">
                      <span>نخ خام ارسالی: {job.rawProductName} ({formatWeight(job.sentWeightKg)} کیلو)</span>
                      <span aria-hidden="true">←</span>
                      <span className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">
                        محصول نهایی: {job.finishedProductName} (لات {job.finishedLotNumber})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        job.status === 'completed'
                          ? 'text-emerald-700 dark:text-[#34D399]'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {job.status === 'completed' ? 'تکمیل و وارد انبار شده' : 'در حال عملیات نزد کارگاه'}
                    </span>
                    {job.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCompletingSub(job);
                          setCompReturnedKg(job.returnedWeightKg);
                          setCompLot(job.finishedLotNumber);
                          setCompDate(getTodayShamsi());
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Package className="w-3.5 h-3.5" />
                        <span>دریافت محصول نهایی و صدور سند کارمزد</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.08] text-xs">
                  <div className="glass-subcard rounded-xl p-3">
                    <div className="text-slate-600 dark:text-[#94A3B8]">وزن برگشتی / افت واقعی</div>
                    <div className="font-code tabular-nums font-bold text-[#141C27] dark:text-[#F8FAFC] mt-1">
                      {formatWeight(job.returnedWeightKg)} کیلو ({toPersianDigits(actualLossPct)}٪ افت)
                    </div>
                  </div>
                  <div className="glass-subcard rounded-xl p-3">
                    <div className="text-slate-600 dark:text-[#94A3B8]">اجرت کارمزد هر کیلو</div>
                    <div className="font-code tabular-nums font-semibold text-[#141C27] dark:text-[#F8FAFC] mt-1">
                      {formatMoney(job.serviceFeePerKgIrr, unit)}
                    </div>
                  </div>
                  <div className="glass-subcard rounded-xl p-3">
                    <div className="text-slate-600 dark:text-[#94A3B8]">جمع اجرت پیمانکار</div>
                    <div className="font-code tabular-nums font-semibold text-amber-700 dark:text-amber-400 mt-1">
                      {formatMoney(job.totalServiceFeeIrr, unit)}
                    </div>
                  </div>
                  <div className="glass-subcard rounded-xl p-3">
                    <div className="text-slate-600 dark:text-[#94A3B8]">بهای تمام‌شده هر کیلو نهایی</div>
                    <div className="font-code tabular-nums font-bold text-[#00668A] dark:text-[#67E8F9] mt-1">
                      {formatMoney(job.finishedUnitCostIrr, unit)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </AnimatedTabPanel>

      {/* HOLOO MODAL: NEW IMPORT DOSSIER */}
      <Modal
        open={showImportModal}
        onOpenChange={(next) => {
          if (!next && !isSubmittingCommercial) setShowImportModal(false);
        }}
        size="lg"
        closeButton
        dismissible={!isSubmittingCommercial}
        title="پنجره ثبت پرونده واردات و سرشکن بهای تمام‌شده نخ"
        className="max-w-4xl w-full text-xs no-print"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <GlisseButton
              type="button"
              variant="glass"
              disabled={isSubmittingCommercial}
              onClick={() => setShowImportModal(false)}
            >
              انصراف
            </GlisseButton>
            <GlisseButton
              type="submit"
              form="commercial-import-form"
              variant="filled"
              tint="#0f766e"
              loading={isSubmittingCommercial}
            >
              ذخیره پرونده واردات
            </GlisseButton>
          </div>
        }
      >
        <form id="commercial-import-form" onSubmit={handleSaveImportDossier} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شماره پرونده واردات</label>
              <input value={impNumber} onChange={(e) => setImpNumber(e.target.value)} placeholder="ورود شماره پرونده گمرکی" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-cyan-400/35" required />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شماره پروفرما (PI)</label>
              <input value={impProforma} onChange={(e) => setImpProforma(e.target.value)} placeholder="ورود شماره پروفرما اینویس" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-cyan-400/35" required />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شماره کوتاژ گمرکی</label>
              <input value={impCotage} onChange={(e) => setImpCotage(e.target.value)} placeholder="ورود شماره کوتاژ اظهارنامه" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code focus:outline-none focus:ring-2 focus:ring-cyan-400/35" />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">تأمین‌کننده / شرکت واردکننده</label>
              <Select
                aria-label="تأمین‌کننده / شرکت واردکننده"
                value={impSupplierId}
                onValueChange={(val) => setImpSupplierId(val)}
                items={parties.map((p) => ({ value: p.id, label: p.name }))}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">ارز و نرخ برابری (ریال)</label>
              <div className="flex gap-2">
                <Select
                  aria-label="ارز واردات"
                  value={impCurrency}
                  onValueChange={(c) => {
                    setImpCurrency(c);
                    setImpRate(getEffectiveExchangeRate(c, impDate, exchangeRates, currencies).rateToIrr);
                  }}
                  items={foreignCurrencies.map((c) => ({ value: c.code, label: c.code }))}
                  className="w-24 shrink-0"
                />
                <MoneyInput
                  value={impRate}
                  onValueChange={(n) => setImpRate(n)}
                  placeholder="نرخ هر واحد ارز"
                  unitLabel="ریال"
                  wrapperClassName="flex-1"
                  className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">مبنای سرشکن هزینه‌های گمرک و حمل</label>
              <Select
                aria-label="مبنای سرشکن هزینه‌های گمرک و حمل"
                value={impMethod}
                onValueChange={(val) => setImpMethod(val as ImportCostAllocationMethod)}
                items={[
                  { value: 'weight', label: 'بر اساس وزن خالص (کیلوگرم)' },
                  { value: 'value', label: 'بر اساس ارزش ارزی اقلام (FOB/CIF)' },
                ]}
                className="w-full"
              />
            </div>
          </div>

          {/* Items */}
          <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#141C27] dark:text-[#F8FAFC]">اقلام نخ محموله</span>
              <button
                type="button"
                onClick={() =>
                  setImpItems((prev) => [
                    ...prev,
                    { productId: products[0]?.id || '', lotNumber: '', weightKg: 0, cartonCount: 0, foreignUnitPrice: 0 },
                  ])
                }
                className="text-[#00668A] dark:text-[#67E8F9] font-semibold hover:underline cursor-pointer"
              >
                + افزودن ردیف نخ
              </button>
            </div>
            {impItems.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={it.productId}
                  onChange={(e) => setImpItems((p) => p.map((x, i) => (i === idx ? { ...x, productId: e.target.value } : x)))}
                  className="col-span-4 px-2 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                >
                  {products.map((pr) => (
                    <option key={pr.id} value={pr.id}>{pr.name}</option>
                  ))}
                </select>
                <input
                  value={it.lotNumber}
                  onChange={(e) => setImpItems((p) => p.map((x, i) => (i === idx ? { ...x, lotNumber: e.target.value } : x)))}
                  placeholder="شماره لات"
                  className="col-span-2 px-2 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code"
                />
                <MoneyInput
                  allowDecimal
                  value={it.weightKg}
                  onValueChange={(n) => setImpItems((p) => p.map((x, i) => (i === idx ? { ...x, weightKg: n } : x)))}
                  placeholder="وزن خالص"
                  unitLabel="کیلو"
                  wrapperClassName="col-span-2"
                  className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                />
                <MoneyInput
                  allowDecimal
                  value={it.foreignUnitPrice}
                  onValueChange={(n) => setImpItems((p) => p.map((x, i) => (i === idx ? { ...x, foreignUnitPrice: n } : x)))}
                  placeholder="نرخ ارزی"
                  unitLabel={impCurrency}
                  wrapperClassName="col-span-2"
                  className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                />
                <div className="col-span-1 font-code text-[11px] text-[#00668A] dark:text-[#67E8F9]">
                  {formatMoney(liveImportPreview.computedItems[idx]?.finalUnitCostIrr || 0, unit, false)}
                </div>
                <button
                  type="button"
                  onClick={() => setImpItems((p) => p.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1 text-rose-600 dark:text-[#FB7185] hover:bg-rose-500/10 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Landed Costs */}
          <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#141C27] dark:text-[#F8FAFC]">هزینه‌های جانبی ترخیص (ریال)</span>
              <button
                type="button"
                onClick={() =>
                  setImpCosts((prev) => [
                    ...prev,
                    { id: `c_${Date.now()}`, title: '', amountIrr: 0, accountCode: '10201' },
                  ])
                }
                className="text-[#00668A] dark:text-[#67E8F9] font-semibold hover:underline cursor-pointer"
              >
                + افزودن هزینه جانبی
              </button>
            </div>
            {impCosts.map((c, idx) => (
              <div
                key={c.id}
                className="glass-subcard p-2.5 rounded-xl space-y-2"
              >
                <div className="grid grid-cols-12 gap-2 items-center">
                  <input
                    value={c.title}
                    onChange={(e) =>
                      setImpCosts((p) =>
                        p.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                      )
                    }
                    placeholder="عنوان هزینه گمرکی، حمل یا بیمه"
                    className="col-span-5 px-2.5 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                  <MoneyInput
                    value={c.amountIrr}
                    onValueChange={(n) =>
                      setImpCosts((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, amountIrr: n } : x
                        )
                      )
                    }
                    placeholder="مبلغ هزینه به ریال"
                    unitLabel="ریال"
                    wrapperClassName="col-span-3"
                    className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  />
                  <select
                    value={c.accountCode}
                    onChange={(e) =>
                      setImpCosts((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, accountCode: e.target.value } : x
                        )
                      )
                    }
                    className="col-span-3 px-2 py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                  >
                    {accounts
                      .filter(
                        (a) =>
                          a.code.startsWith('101') ||
                          a.code.startsWith('102') ||
                          a.code === '30101'
                      )
                      .map((a) => (
                        <option key={a.id} value={a.code}>
                          {a.code} — {a.title}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setImpCosts((p) => p.filter((_, i) => i !== idx))}
                    className="col-span-1 p-1 text-rose-600 dark:text-[#FB7185] hover:bg-rose-500/10 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="inline-flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
                    <Switch
                      checked={!!c.isRecoverableVat}
                      onCheckedChange={(checked) =>
                        setImpCosts((p) =>
                          p.map((x, i) =>
                            i === idx ? { ...x, isRecoverableVat: checked } : x
                          )
                        )
                      }
                      aria-label="مالیات ارزش افزوده قابل کسر گمرکی"
                    />
                    <span>
                      مالیات ارزش افزوده قابل کسر گمرکی (ثبت در معین ۳۰۳۰۲ به‌جای بهای تمام‌شده کالا)
                    </span>
                  </div>
                  {c.accountCode === '30101' && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-600 dark:text-[#94A3B8]">ترخیص‌کار / شرکت حمل:</span>
                      <select
                        value={c.partyId || ''}
                        onChange={(e) => {
                          const chosen = parties.find((pt) => pt.id === e.target.value);
                          setImpCosts((p) =>
                            p.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    partyId: chosen?.id,
                                    partyName: chosen?.name,
                                  }
                                : x
                            )
                          );
                        }}
                        className="px-2 py-1 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] text-[11px]"
                      >
                        <option value="">تأمین‌کننده اصلی پرونده</option>
                        {parties.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="glass-subcard p-3 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <span>
              ارزش ارزی:{' '}
              <strong className="font-code text-[#141C27] dark:text-[#F8FAFC]">
                {toPersianDigits(liveImportPreview.totalForeignAmount.toLocaleString('en-US'))}{' '}
                {impCurrency}
              </strong>
            </span>
            <span>
              هزینه‌های سرشکن‌شونده:{' '}
              <strong className="font-code text-[#141C27] dark:text-[#F8FAFC]">
                {formatMoney(liveImportPreview.totalLandedCostsIrr, unit)}
              </strong>
            </span>
            {liveImportPreview.totalRecoverableVatIrr > 0 && (
              <span className="text-indigo-700 dark:text-indigo-400">
                اعتبار ارزش افزوده (۳۰۳۰۲):{' '}
                <strong className="font-code">
                  {formatMoney(liveImportPreview.totalRecoverableVatIrr, unit)}
                </strong>
              </span>
            )}
            <span>
              بهای تمام‌شده کل (۱۰۵۰۱):{' '}
              <strong className="font-code text-[#00668A] dark:text-[#67E8F9]">
                {formatMoney(liveImportPreview.grandTotalLandedIrr, unit)}
              </strong>
            </span>
          </div>
        </form>
      </Modal>

      {/* HOLOO MODAL: NEW SALES ORDER */}
      <Modal
        open={showOrderModal}
        onOpenChange={(next) => {
          if (!next && !isSubmittingCommercial) setShowOrderModal(false);
        }}
        size="md"
        closeButton
        dismissible={!isSubmittingCommercial}
        title="پنجره ثبت سفارش فروش (پیش از باسکول و حواله خروج)"
        className="max-w-xl w-full text-xs no-print"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <GlisseButton
              type="button"
              variant="glass"
              disabled={isSubmittingCommercial}
              onClick={() => setShowOrderModal(false)}
            >
              انصراف
            </GlisseButton>
            <GlisseButton
              type="submit"
              form="commercial-order-form"
              variant="filled"
              tint="#0f766e"
              loading={isSubmittingCommercial}
            >
              ثبت سفارش
            </GlisseButton>
          </div>
        }
      >
        <form id="commercial-order-form" onSubmit={handleCreateOrder} className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-500 mb-1">مشتری</label>
            <Combobox
              aria-label="انتخاب مشتری"
              value={ordPartyId || null}
              onValueChange={(val) => {
                if (val) setOrdPartyId(val);
              }}
              items={parties.map((p) => ({ value: p.id, label: p.name }))}
              placeholder="جستجو و انتخاب مشتری..."
              empty="مشتری یافت نشد."
              className="w-full"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">نخ درخواستی</label>
            <Combobox
              aria-label="انتخاب نخ درخواستی"
              value={ordProductId || null}
              onValueChange={(val) => {
                if (!val) return;
                setOrdProductId(val);
                const pr = products.find((x) => x.id === val);
                if (pr) setOrdUnitPrice(pr.sellPrice);
              }}
              items={products.map((pr) => ({
                value: pr.id,
                label: `${pr.name} (موجودی: ${formatWeight(pr.stock)} کیلو)`,
              }))}
              placeholder="جستجو و انتخاب نخ..."
              empty="کالایی یافت نشد."
              className="w-full"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">تعداد کارتن</label>
              <MoneyInput
                allowDecimal
                value={ordCartons}
                onValueChange={(n) => setOrdCartons(n)}
                placeholder="تعداد بسته"
                unitLabel="کارتن"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">وزن تقریبی (کیلوگرم)</label>
              <MoneyInput
                allowDecimal
                value={ordWeightKg}
                onValueChange={(n) => setOrdWeightKg(n)}
                placeholder="وزن سفارش"
                unitLabel="کیلوگرم"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">نرخ توافقی (ریال/کیلو)</label>
              <MoneyInput
                value={ordUnitPrice}
                onValueChange={(n) => setOrdUnitPrice(n)}
                placeholder="قیمت هر کیلو"
                unitLabel="ریال"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
          </div>
          <div>
            <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">توضیحات ارسال به انبار</label>
            <input value={ordNotes} onChange={(e) => setOrdNotes(e.target.value)} placeholder="شرایط تحویل یا توضیحات انبار" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]" />
          </div>
        </form>
      </Modal>

      {/* HOLOO MODAL: WEIGHBRIDGE DISPATCH */}
      <Modal
        open={Boolean(dispatchingOrder)}
        onOpenChange={(next) => {
          if (!next && !isSubmittingCommercial) setDispatchingOrder(null);
        }}
        size="md"
        closeButton
        dismissible={!isSubmittingCommercial}
        title={
          dispatchingOrder
            ? `پنجره توزین باسکول و صدور حواله خروج (${dispatchingOrder.orderNumber})`
            : ''
        }
        className="max-w-xl w-full text-xs no-print"
        footer={
          dispatchingOrder && (
            <div className="flex items-center justify-end gap-2 w-full">
              <GlisseButton
                type="button"
                variant="glass"
                disabled={isSubmittingCommercial}
                onClick={() => setDispatchingOrder(null)}
              >
                انصراف
              </GlisseButton>
              <GlisseButton
                type="button"
                variant="filled"
                tint="#0f766e"
                loading={isSubmittingCommercial}
                onClick={async () => {
                  if (isSubmittingCommercial) return;
                  setIsSubmittingCommercial(true);
                  try {
                    await dispatchSalesOrder(dispatchingOrder.id, {
                      dispatchDate: dispDate,
                      driverName: dispDriver,
                      plateNumber: dispPlate,
                      items: dispItems,
                    });
                    setDispatchingOrder(null);
                  } finally {
                    setIsSubmittingCommercial(false);
                  }
                }}
              >
                تایید باسکول و صدور حواله خروج
              </GlisseButton>
            </div>
          )
        }
      >
        {dispatchingOrder && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">تاریخ خروج</label>
                <input value={dispDate} onChange={(e) => setDispDate(e.target.value)} placeholder="تاریخ خروج شمسی" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">نام راننده</label>
                <input value={dispDriver} onChange={(e) => setDispDriver(e.target.value)} placeholder="ورود نام و نام خانوادگی راننده" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">پلاک خودرو</label>
                <input value={dispPlate} onChange={(e) => setDispPlate(e.target.value)} placeholder="ورود شماره پلاک خودرو" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]" />
              </div>
            </div>
            {dispItems.map((it, idx) => (
              <div key={idx} className="glass-subcard p-3 rounded-xl space-y-2">
                <div className="font-semibold text-[#141C27] dark:text-[#F8FAFC]">{it.productName}</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">وزن واقعی باسکول (کیلوگرم)</label>
                    <MoneyInput
                      allowDecimal
                      value={it.actualWeighedKg}
                      onValueChange={(n) =>
                        setDispItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, actualWeighedKg: n } : x))
                        )
                      }
                      placeholder="وزن خالص روی باسکول"
                      unitLabel="کیلوگرم"
                      className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">تعداد کارتن بارگیری‌شده</label>
                    <MoneyInput
                      allowDecimal
                      value={it.actualCartons}
                      onValueChange={(n) =>
                        setDispItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, actualCartons: n } : x))
                        )
                      }
                      placeholder="تعداد بسته تحویلی"
                      unitLabel="کارتن"
                      className="py-1.5 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* PRINTABLE BARCODE LABEL MODAL */}
      <AnimatePresence>
        {barcodeOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MODAL_BACKDROP_TRANSITION}
            onClick={() => setBarcodeOrder(null)}
            role="dialog"
            aria-modal="true"
            aria-label="برچسب بارکد کارتن و شماره لات"
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0B131E]/75 backdrop-blur-md p-4 overflow-y-auto"
          >
            <motion.div
              initial={MODAL_DIALOG_INITIAL}
              animate={MODAL_DIALOG_ANIMATE}
              exit={MODAL_DIALOG_EXIT}
              transition={MODAL_SPRING_TRANSITION}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90dvh] overflow-y-auto glass-panel active-card-glow rounded-[24px]"
            >
            <div className="px-5 py-3.5 bg-slate-100/85 dark:bg-[#0B131E]/90 border-b border-slate-200/70 dark:border-white/[0.10] text-[#141C27] dark:text-[#F8FAFC] flex items-center justify-between no-print">
              <div className="text-sm font-bold">برچسب بارکد کارتن و شماره لات نخ ({barcodeOrder.orderNumber})</div>
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setBarcodeOrder(null)}
                className="p-1.5 rounded-xl glass-pill text-slate-600 dark:text-[#94A3B8] hover:text-[#141C27] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {barcodeOrder.items.map((it, idx) => (
                <div key={idx} className="p-4 border-2 border-slate-900 rounded-lg bg-white text-slate-900 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                    <span className="font-bold text-xs">{profile.companyName}</span>
                    <span className="font-code text-xs font-bold">{barcodeOrder.dispatchNumber || barcodeOrder.orderNumber}</span>
                  </div>
                  <div className="text-sm font-extrabold">{it.productName}</div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-code tabular-nums">
                    <div>لات: <strong>{it.lotNumber || 'STD-01'}</strong></div>
                    <div>کارتن: <strong>{toPersianDigits(it.actualCartons || it.orderedCartons)}</strong></div>
                    <div>وزن خالص: <strong>{formatWeight(it.actualWeighedKg || it.orderedWeightKg)} kg</strong></div>
                  </div>
                  <div className="pt-1">
                    <CartonBarcodeSvg value={`${it.sku}-${it.lotNumber || 'LOT'}-${barcodeOrder.orderNumber}`} />
                    <div className="text-center font-code text-[11px] tracking-widest mt-1">
                      {it.sku}-{it.lotNumber || 'LOT'}-{barcodeOrder.orderNumber}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="px-5 py-3 bg-slate-100/80 dark:bg-[#0B131E]/85 border-t border-slate-200/70 dark:border-white/[0.10] flex justify-end gap-2 no-print">
              <button type="button" onClick={() => setBarcodeOrder(null)} className="glass-pill px-4 py-2 text-xs font-medium text-[#141C27] dark:text-[#F8FAFC] rounded-xl cursor-pointer">بستن</button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#00668A] hover:bg-[#0284C7] dark:bg-sky-400 dark:hover:bg-cyan-300 text-white dark:text-[#00354A] cyan-glow rounded-xl transition-colors cursor-pointer">
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ برچسب</span>
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HOLOO MODAL: NEW SUBCONTRACT JOB */}
      <Modal
        open={showSubModal}
        onOpenChange={(next) => {
          if (!next && !isSubmittingCommercial) setShowSubModal(false);
        }}
        size="md"
        closeButton
        dismissible={!isSubmittingCommercial}
        title="پنجره ارسال نخ به پیمانکار رنگرزی / بافندگی"
        className="max-w-xl w-full text-xs no-print"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <GlisseButton
              type="button"
              variant="glass"
              disabled={isSubmittingCommercial}
              onClick={() => setShowSubModal(false)}
            >
              انصراف
            </GlisseButton>
            <GlisseButton
              type="submit"
              form="commercial-sub-form"
              variant="filled"
              tint="#0f766e"
              loading={isSubmittingCommercial}
            >
              ثبت حواله پیمانکاری
            </GlisseButton>
          </div>
        }
      >
        <form
          id="commercial-sub-form"
          onSubmit={async (e) => {
            if (isSubmittingCommercial) {
              e.preventDefault();
              return;
            }
            setIsSubmittingCommercial(true);
            try {
              await handleCreateSubcontract(e);
            } finally {
              setIsSubmittingCommercial(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-500 mb-1">کارگاه / پیمانکار</label>
              <Combobox
                aria-label="انتخاب پیمانکار"
                value={subContractorId || null}
                onValueChange={(val) => {
                  if (val) setSubContractorId(val);
                }}
                items={parties.map((p) => ({ value: p.id, label: p.name }))}
                placeholder="جستجو و انتخاب پیمانکار..."
                empty="پیمانکاری یافت نشد."
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">نوع عملیات پیمانکاری</label>
              <Select
                aria-label="نوع عملیات پیمانکاری"
                value={subProcess}
                onValueChange={(val) => setSubProcess(val as 'dyeing' | 'weaving' | 'twisting')}
                items={[
                  { value: 'dyeing', label: 'رنگرزی نخ (تکمیل رنگ)' },
                  { value: 'weaving', label: 'کارمزد بافندگی' },
                  { value: 'twisting', label: 'دولاتابی و بوبین‌پیچی' },
                ]}
                className="w-full"
              />
            </div>
          </div>
          <div>
            <label className="block text-slate-500 mb-1">نخ خام ارسالی از انبار</label>
            <Combobox
              aria-label="انتخاب نخ خام ارسالی"
              value={subRawProductId || null}
              onValueChange={(val) => {
                if (val) setSubRawProductId(val);
              }}
              items={products.map((p) => ({
                value: p.id,
                label: `${p.name} (موجودی: ${formatWeight(p.stock)} kg)`,
              }))}
              placeholder="جستجو و انتخاب نخ خام..."
              empty="کالایی یافت نشد."
              className="w-full"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">وزن ارسالی</label>
              <MoneyInput
                allowDecimal
                value={subSentKg}
                onValueChange={(n) => setSubSentKg(n)}
                placeholder="وزن نخ ارسالی"
                unitLabel="کیلوگرم"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">افت مجاز</label>
              <MoneyInput
                allowDecimal
                value={subLossPct}
                onValueChange={(n) => setSubLossPct(n)}
                placeholder="درصد افت رنگرزی"
                unitLabel="٪"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">اجرت هر کیلو</label>
              <MoneyInput
                value={subFeePerKg}
                onValueChange={(n) => setSubFeePerKg(n)}
                placeholder="اجرت کارمزد هر کیلو"
                unitLabel="ریال"
                className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">نام محصول نهایی رنگ‌شده/تکمیل‌شده</label>
              <input value={subFinishedName} onChange={(e) => setSubFinishedName(e.target.value)} placeholder="عنوان نخ تکمیل‌شده پس از رنگرزی" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC]" />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شماره لات جدید</label>
              <input value={subFinishedLot} onChange={(e) => setSubFinishedLot(e.target.value)} placeholder="کد لات رنگ جدید" className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code" />
            </div>
          </div>
        </form>
      </Modal>

      {/* HOLOO MODAL: COMPLETE SUBCONTRACT */}
      {(() => {
        const normalLossKg = completingSub
          ? Number((completingSub.sentWeightKg * (completingSub.expectedLossPct / 100)).toFixed(2))
          : 0;
        const actualLossKg = completingSub
          ? Math.max(0, Number((completingSub.sentWeightKg - compReturnedKg).toFixed(2)))
          : 0;
        const abnormalLossKg = Math.max(0, Number((actualLossKg - normalLossKg).toFixed(2)));
        const abnormalCostIrr = completingSub
          ? Math.round(abnormalLossKg * completingSub.rawUnitCostIrr)
          : 0;
        const serviceFeeIrr = completingSub
          ? Math.round(compReturnedKg * completingSub.serviceFeePerKgIrr)
          : 0;
        const serviceVatIrr = compIncludeVat ? Math.round(serviceFeeIrr * 0.1) : 0;

        return (
          <Modal
            open={Boolean(completingSub)}
            onOpenChange={(next) => {
              if (!next && !isSubmittingCommercial) setCompletingSub(null);
            }}
            size="sm"
            closeButton
            dismissible={!isSubmittingCommercial}
            title={completingSub ? `دریافت محصول تکمیل‌شده (${completingSub.jobNumber})` : ''}
            className="max-w-md w-full text-xs no-print"
            footer={
              completingSub && (
                <div className="flex items-center justify-end gap-2 w-full">
                  <GlisseButton
                    type="button"
                    variant="glass"
                    disabled={isSubmittingCommercial}
                    onClick={() => setCompletingSub(null)}
                  >
                    انصراف
                  </GlisseButton>
                  <GlisseButton
                    type="button"
                    variant="filled"
                    tint="#0f766e"
                    loading={isSubmittingCommercial}
                    onClick={async () => {
                      if (isSubmittingCommercial) return;
                      setIsSubmittingCommercial(true);
                      try {
                        await completeSubcontractJob(completingSub.id, {
                          returnedWeightKg: compReturnedKg,
                          completionDate: compDate,
                          finishedLotNumber: compLot,
                          includeServiceVat: compIncludeVat,
                        });
                        setCompletingSub(null);
                        setCompIncludeVat(false);
                      } finally {
                        setIsSubmittingCommercial(false);
                      }
                    }}
                  >
                    ثبت ورود محصول و سند کارمزد
                  </GlisseButton>
                </div>
              )
            }
          >
            {completingSub && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">
                    وزن واقعی برگشتی از کارگاه (کیلوگرم) — ارسالی:{' '}
                    <span className="font-code">{formatWeight(completingSub.sentWeightKg)}</span> کیلو
                  </label>
                  <MoneyInput
                    allowDecimal
                    value={compReturnedKg}
                    onValueChange={(n) => setCompReturnedKg(n)}
                    placeholder="ورود وزن واقعی برگشتی از کارگاه"
                    unitLabel="کیلوگرم"
                    className="py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-bold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">تاریخ ورود به انبار</label>
                    <input
                      value={compDate}
                      onChange={(e) => setCompDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-[#94A3B8] mb-1">شماره لات رنگ نهایی</label>
                    <input
                      value={compLot}
                      onChange={(e) => setCompLot(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300/70 dark:border-white/[0.14] bg-white/80 dark:bg-[#0B131E]/75 text-[#141C27] dark:text-[#F8FAFC] font-code"
                    />
                  </div>
                </div>

                <div className="glass-subcard flex items-center gap-2.5 p-2.5 rounded-xl">
                  <Switch
                    checked={compIncludeVat}
                    onCheckedChange={(checked) => setCompIncludeVat(checked)}
                    aria-label="شمول ۱۰٪ مالیات ارزش افزوده روی اجرت پیمانکاری"
                  />
                  <span className="text-[#141C27] dark:text-[#F8FAFC]">
                    شمول ۱۰٪ مالیات ارزش افزوده روی اجرت پیمانکاری (ثبت اعتبار در معین ۳۰۳۰۲)
                  </span>
                </div>

                <div className="glass-subcard p-3 rounded-xl space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-[#94A3B8]">افت مجاز ({toPersianDigits(completingSub.expectedLossPct)}٪):</span>
                    <span className="font-code tabular-nums text-[#141C27] dark:text-[#F8FAFC]">{formatWeight(normalLossKg)} کیلوگرم</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-[#94A3B8]">افت واقعی:</span>
                    <span className="font-code tabular-nums text-[#141C27] dark:text-[#F8FAFC]">{formatWeight(actualLossKg)} کیلوگرم</span>
                  </div>
                  {abnormalLossKg > 0 && (
                    <div className="flex justify-between text-rose-700 dark:text-[#FB7185] font-semibold">
                      <span>افت غیرعادی (سند هزینه ضایعات ۸۰۴۰۱):</span>
                      <span className="font-code tabular-nums">
                        {formatWeight(abnormalLossKg)} کیلو ({formatMoney(abnormalCostIrr, unit)})
                      </span>
                    </div>
                  )}
                  {serviceVatIrr > 0 && (
                    <div className="flex justify-between text-indigo-700 dark:text-indigo-400 font-semibold">
                      <span>۱۰٪ ارزش افزوده اجرت (معین ۳۰۳۰۲):</span>
                      <span className="font-code tabular-nums">{formatMoney(serviceVatIrr, unit)}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Modal>
        );
      })()}
    </div>
  );
};
