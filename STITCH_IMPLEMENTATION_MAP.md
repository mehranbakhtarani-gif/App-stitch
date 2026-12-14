# Stitch-to-React implementation map

This map covers every design asset currently present in `stitch-reference/`. The source HTML is a visual/interaction specification; static sample values in those files are not production data and must not be copied into the accounting store.

## Global shell and design assets

| Reference asset | React/CSS target | Implementation scope |
|---|---|---|
| `billion.co_design_system.md` | `src/index.css`, `src/lib/uiThemeCustomizer.ts`, shared UI primitives | Color tokens, typography, 8px rhythm, 48px grid, glass surfaces, borders, radii, elevation, motion, status language, RTL and tabular numerals |
| `billion.co_midnight_obsidian_canvas_backdrop.html` | `src/index.css`, `src/components/stitch/StitchAtmosphericBackdropModal.tsx`, `src/components/stitch/StitchDesktopView.tsx` | Ambient grid, radial cyan/emerald light fields, dark/light canvas and floating chrome |
| `billion.co_1.html` | `src/components/DashboardView.tsx`, `src/components/stitch/StitchDesktopView.tsx`, `src/components/dashboard/*` | Desktop financial command center, KPI/bento layout, charts, quick actions, alerts, navigation and contextual surfaces |
| `billion.co_pwa.html` | `src/App.tsx`, `src/components/stitch/StitchMobileDashboard.tsx`, mobile module views | PWA header, six primary widgets, operational extensions, five-item bottom dock, module drawer, widget editor and mobile sheets |

## Desktop modules and forms

| Reference | Screen | React targets |
|---|---|---|
| `billion.co_2.html` | خزانه‌داری و مدیریت چک‌های صیادی | `TreasuryView.tsx`, `ChequeCashflowCalendar.tsx`, `ChequeMaturityTimeline.tsx`, `BatchChequeWizardModal.tsx`, `BankSmsParserModal.tsx` |
| `billion.co_3.html` | فاکتورها و کارپوشه سامانه مودیان | `InvoicesView.tsx`, `InvoiceInspectorDrawer.tsx`, `InvoiceTemplateDesigner.tsx`, `DocumentLifecycleTimeline.tsx`, `MoadianQrCode.tsx`, `PrintPreviewModal.tsx` |
| `billion.co_4.html` | اسناد حسابداری و دفتر کل | `VouchersView.tsx`, `AccountsView.tsx`, `VoucherTemplateBar.tsx`, `VoucherTemplatesManagerModal.tsx`, `RecurringVouchersModal.tsx` |
| `billion.co_5.html` | انبارداری و مدیریت موجودی کالا | `InventoryView.tsx`, `WarehouseCrmOpsView.tsx`, `UniversalExcelImportModal.tsx`, `PriceListBuilderModal.tsx` |
| `billion.co_6.html` | مدیریت طرف‌حساب‌ها و اعتبار | `PartiesView.tsx`, `PartyLedgerDrawer.tsx`, `ReceivablesFollowupDrawer.tsx`, `AgingDrilldownBar.tsx` |
| `billion.co_7.html` | مدیریت ارز، طلا و تسعیر | `CurrenciesView.tsx`, `LiveFxTickerCard.tsx` |
| `billion.co_8.html` | گزارشات جامع و صورت‌های مالی | `ReportsView.tsx`, `ReportPrintPdfModal.tsx`, `ConsolidatedStatementModal.tsx`, `PeriodComparisonCard.tsx` |
| `billion.co_9.html` | تنظیمات سامانه و سال مالی | `SettingsView.tsx`, `UiThemeCustomizerPanel.tsx`, `SafetyBackupManagerPanel.tsx`, `OfflineFirstControlPanel.tsx`, `SystemResetCenter.tsx` |
| `billion.co_10.html` | سامانه مودیان و مالیات بر ارزش افزوده | `VatReadinessTracker.tsx`, `InvoicesView.tsx`, `MoadianQrCode.tsx`, `ReportsView.tsx` |
| `billion.co_11.html` | حقوق و دستمزد | `CorporateView.tsx` (payroll workspace) |
| `billion.co_12.html` | دارایی‌های ثابت و استهلاک | `CorporateView.tsx` (fixed-asset workspace and existing asset records) |
| `billion.co_13.html` | بودجه‌بندی و مراکز هزینه | `CorporateView.tsx`, `CostCenterBudgetVarianceStrip.tsx` |
| `billion.co_14.html` | ورود و انتخاب شرکت | `App.tsx`, `SessionLockModal.tsx`, company/profile selection flow |
| `billion.co_15.html` | پیش‌نمایش رسمی سند و فاکتور | `PrintPreviewModal.tsx`, invoice/voucher print templates |

## Mobile module screens

| Reference | Screen | React targets |
|---|---|---|
| `billion.co_16.html` | فاکتورها (موبایل) | `InvoicesView.tsx`, `InvoiceInspectorDrawer.tsx` |
| `billion.co_17.html` | خزانه و چک (موبایل) | `TreasuryView.tsx`, `ChequeMaturityTimeline.tsx`, `BatchChequeWizardModal.tsx` |
| `billion.co_18.html` | منو و ماژول‌ها (موبایل) | `App.tsx` mobile module drawer and navigation |
| `billion.co_19.html` | اسناد حسابداری (موبایل) | `VouchersView.tsx`, `AccountsView.tsx` |
| `billion.co_20.html` | انبار و کالا (موبایل) | `InventoryView.tsx`, `WarehouseCrmOpsView.tsx` |
| `billion.co_21.html` | طرف‌حساب‌ها (موبایل) | `PartiesView.tsx`, `PartyLedgerDrawer.tsx` |
| `billion.co_22.html` | سامانه مودیان (موبایل) | `InvoicesView.tsx`, `VatReadinessTracker.tsx` |
| `billion.co_23.html` | ورود و قفل بیومتریک (موبایل) | `SessionLockModal.tsx`; preserve the implemented PIN/session-lock behavior and do not claim native biometric authentication unless it exists |
| `billion.co_24.html` | ارز و طلا (موبایل) | `CurrenciesView.tsx`, `LiveFxTickerCard.tsx` |
| `billion.co_25.html` | گزارشات جامع (موبایل) | `ReportsView.tsx`, `ReportPrintPdfModal.tsx` |
| `billion.co_26.html` | حقوق و دستمزد (موبایل) | `CorporateView.tsx` payroll workspace |
| `billion.co_27.html` | دارایی‌های ثابت (موبایل) | `CorporateView.tsx` fixed-asset workspace |
| `billion.co_28.html` | بودجه‌بندی (موبایل) | `CorporateView.tsx`, `CostCenterBudgetVarianceStrip.tsx` |
| `billion.co_29.html` | تنظیمات (موبایل) | `SettingsView.tsx`, settings subpanels and backup controls |
| `billion.co_30.html` | پیش‌نمایش رسمی (موبایل) | `PrintPreviewModal.tsx` |

## Cross-module forms and overlays

| Reference | Form family | React targets |
|---|---|---|
| `billion.co_31.html` | فرم کدینگ حسابداری و مراکز هزینه | `AccountsView.tsx`, `CorporateView.tsx` |
| `billion.co_32.html` | فرم‌های ثبت سند حسابداری و فاکتور | `VouchersView.tsx`, `InvoicesView.tsx`, `InvoiceTemplateDesigner.tsx`, `InvoiceInspectorDrawer.tsx` |
| `billion.co_33.html` | فرم‌های چک، تنخواه و مغایرت بانکی | `TreasuryView.tsx`, `FinanceOpsView.tsx`, `BatchChequeWizardModal.tsx`, `BankSmsParserModal.tsx` |
| `billion.co_34.html` | فرم‌های تعریف کالا، انتقال و انبارگردانی | `InventoryView.tsx`, `WarehouseCrmOpsView.tsx`, `UniversalExcelImportModal.tsx` |
| `billion.co_35.html` | فرم طرف‌حساب و تنظیمات شرکتی/مالیاتی | `PartiesView.tsx`, `CorporateView.tsx`, `SettingsView.tsx` |

## Execution and integrity rules

- This file is the exhaustive reference-to-component inventory; it is not a declaration that visual parity has already passed review.
- Batch A establishes the global canvas, shared dark surfaces, RTL document semantics, mobile PWA core widgets and dock naming. Desktop/mobile screenshot comparison is still required.
- Batches B–D must be checked screen-by-screen against the corresponding HTML, including empty states, filters, table density, form validation, drawers, modals, responsive breakpoints and focus/hover/pressed states.
- Preserve `AccountingContext`, Dexie persistence, P2P Mesh synchronization, offline queues, accounting calculations, scanner and SMS parsing, batch cheque flows, Excel import/export and all existing `data-testid` attributes.
- Never import fabricated sample figures from Stitch into live accounting records. Moadian local drafts/QR placeholders must not be presented as authority-submitted or authority-confirmed documents. A PIN lock must not be represented as biometric authentication.
- Any additional operational controls absent from a reference screen remain available in the corresponding toolbar or logical action group.
- No merge to `main` or change to the production PWA is authorized by this implementation task.
