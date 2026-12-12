import assert from 'node:assert/strict';
import {
  divRoundHalfToEvenBigInt,
  IrrBoundaryError,
  mulDivRoundIrr,
  mulQtyByIrr,
  percentOfIrr,
} from '../src/shared/moneyMath';
import {
  convertForeignLinesToBalancedIrr,
  convertForeignToIrr,
} from '../src/lib/currency';
import { buildInvoiceVoucherLines } from '../src/lib/accountingEngine';
import { Invoice } from '../src/types/accounting';

let passed = 0;

function runCase(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('Running Phase 1 Accounting & Numerical Integrity Audit Tests...');

runCase('1. Banker Rounding (Round Half-to-Even) eliminates +0.5 IRR systematic upward bias', () => {
  // Exact midpoints round to nearest EVEN integer
  assert.equal(divRoundHalfToEvenBigInt(1n, 2n), 0n);   // 0.5 -> 0 (even)
  assert.equal(divRoundHalfToEvenBigInt(3n, 2n), 2n);   // 1.5 -> 2 (even)
  assert.equal(divRoundHalfToEvenBigInt(5n, 2n), 2n);   // 2.5 -> 2 (even)
  assert.equal(divRoundHalfToEvenBigInt(7n, 2n), 4n);   // 3.5 -> 4 (even)
  assert.equal(divRoundHalfToEvenBigInt(-5n, 2n), -2n); // -2.5 -> -2 (even)
  assert.equal(divRoundHalfToEvenBigInt(-7n, 2n), -4n); // -3.5 -> -4 (even)

  // mulQtyByIrr exact midpoints
  assert.equal(mulQtyByIrr(0.5, 5), 2); // 2.5 -> 2 (even)
  assert.equal(mulQtyByIrr(0.5, 7), 4); // 3.5 -> 4 (even)

  // percentOfIrr exact midpoints (10% of 5 = 0.5 -> 0, 10% of 15 = 1.5 -> 2, 10% of 25 = 2.5 -> 2)
  assert.equal(percentOfIrr(5, 10), 0);
  assert.equal(percentOfIrr(15, 10), 2);
  assert.equal(percentOfIrr(25, 10), 2);
  assert.equal(percentOfIrr(35, 10), 4);

  // mulDivRoundIrr exact midpoints
  assert.equal(mulDivRoundIrr(5, 1, 2), 2);
  assert.equal(mulDivRoundIrr(7, 1, 2), 4);
});

runCase('2. convertForeignToIrr enforces safe-integer boundary and exact BigInt scaling', () => {
  // Huge FX amount exceeding Number.MAX_SAFE_INTEGER must throw IrrBoundaryError instead of silent float precision loss
  assert.throws(
    () => convertForeignToIrr(100_000_000_000, 1_000_000),
    IrrBoundaryError
  );

  // Exact midpoint FX conversion uses Banker's Rounding: 0.0005 * 5000 = 2.5 -> 2
  assert.equal(convertForeignToIrr(0.0005, 5000), 2);
  // 0.0005 * 7000 = 3.5 -> 4
  assert.equal(convertForeignToIrr(0.0005, 7000), 4);
});

runCase('3. convertForeignLinesToBalancedIrr avoids float drift in 0.1 + 0.2 == 0.3 FX totals', () => {
  const res = convertForeignLinesToBalancedIrr(
    [
      { accountCode: '10201', accountTitle: 'بانک ارزی', description: 'دریافت ۱', debit: 0, credit: 0, foreignDebit: 0.1 },
      { accountCode: '10201', accountTitle: 'بانک ارزی', description: 'دریافت ۲', debit: 0, credit: 0, foreignDebit: 0.2 },
      { accountCode: '10401', accountTitle: 'مشتری', description: 'تسویه', debit: 0, credit: 0, foreignCredit: 0.3 },
    ],
    833_333.33,
    2
  );
  assert.equal(res.totalDebitIrr, res.totalCreditIrr);
  assert.ok(res.totalDebitIrr > 0);
});

runCase('4. buildInvoiceVoucherLines rejects unbalanced sale/purchase settlement and fractional payments', () => {
  const baseSale: Invoice = {
    id: 'inv-p1-sale',
    ownerId: 'owner-test-1',
    invoiceNumber: 'S-1405-9901',
    invoiceType: 'sale',
    date: '1405/03/15',
    partyId: 'party-1',
    partyName: 'بافندگی آزمایشی',
    warehouse: 'انبار مرکزی',
    subtotal: 10_000_000,
    discount: 0,
    vatAmount: 1_000_000,
    grandTotal: 11_000_000,
    paidCash: 5_000_000,
    paidBank: 0,
    paidCheque: 0,
    creditAmount: 5_000_000, // 5M + 5M = 10M !== 11M (unbalanced!)
    status: 'issued',
    items: [],
  };

  assert.throws(
    () => buildInvoiceVoucherLines(baseSale, 6_000_000),
    /عدم تراز تسویه فاکتور فروش/
  );

  // Fractional Rial in paidCash must throw IrrBoundaryError
  assert.throws(
    () =>
      buildInvoiceVoucherLines(
        { ...baseSale, paidCash: 5_000_000.5, creditAmount: 5_999_999.5 },
        6_000_000
      ),
    IrrBoundaryError
  );

  // Balanced sale succeeds and emits strictly balanced double-entry lines
  const balancedLines = buildInvoiceVoucherLines(
    { ...baseSale, paidCash: 5_000_000, creditAmount: 6_000_000 },
    6_000_000
  );
  const sumD = balancedLines.reduce((s, l) => s + l.debit, 0);
  const sumC = balancedLines.reduce((s, l) => s + l.credit, 0);
  assert.equal(sumD, sumC);
  assert.equal(sumD, 17_000_000); // 11M settlement + 6M COGS

  // Unbalanced purchase settlement must also throw
  const badPurchase: Invoice = {
    ...baseSale,
    id: 'inv-p1-purchase',
    invoiceNumber: 'P-1405-9901',
    invoiceType: 'purchase',
    paidCash: 1_000_000,
    creditAmount: 9_000_000, // 10M !== 11M
  };
  assert.throws(
    () => buildInvoiceVoucherLines(badPurchase, 0),
    /عدم تراز تسویه فاکتور خرید/
  );
});

console.log(`✅ All ${passed} Phase 1 Accounting & Math Audit test cases passed!`);
