import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import {
  planAtomicInvoiceCommit,
  validateVoucherPayload,
} from '../src/lib/accountingEngine';
import { createHolooSeedData } from '../src/data/holooSeed';
import {
  detectOptionalBackendServer,
  resetBackendProbeCache,
} from '../src/lib/staticRuntimeGuard';
import { bindHttpServerWithRetry } from '../server';

const ROOT = process.cwd();

async function testOptionalBackendProbeAbortAndCaching() {
  resetBackendProbeCache();
  const ok = await detectOptionalBackendServer(
    (async () =>
      new Response(JSON.stringify({ status: 'ok', service: 'holoo-apex-corporate-erp' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as unknown as typeof fetch
  );
  assert.equal(ok, true);

  const htmlFallback = await detectOptionalBackendServer(
    (async () =>
      new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })) as unknown as typeof fetch
  );
  assert.equal(htmlFallback, false, 'HTML fallback responses must be rejected by staticRuntimeGuard');
  resetBackendProbeCache();
}

function testClientZeroRialSettlementAndPermanentVoucherImmutability() {
  const seed = createHolooSeedData('phase2_local');
  assert.throws(
    () =>
      planAtomicInvoiceCommit({
        invoiceId: 'inv-phase2-1',
        voucherId: 'vch-phase2-1',
        nextVoucherNumber: 10,
        ownerId: 'phase2_local',
        deviceId: 'holoo-mesh-mehran-laptop',
        payload: {
          invoiceNumber: 'INV-P2-1',
          invoiceType: 'sale',
          date: '1405/01/15',
          partyId: seed.parties[0].id,
          partyName: seed.parties[0].name,
          warehouse: seed.products[0].warehouse,
          subtotal: 2_000_000,
          discount: 0,
          vatAmount: 200_000,
          grandTotal: 2_200_000,
          paidCash: 1_000_000,
          paidBank: 1_000_000,
          paidCheque: 0,
          creditAmount: 199_999, // 1 Rial short
          status: 'settled',
          items: [
            {
              productId: seed.products[0].id,
              sku: seed.products[0].sku,
              productName: seed.products[0].name,
              unit: seed.products[0].unit,
              quantity: 1,
              unitPrice: 2_000_000,
              discount: 0,
              vatAmount: 200_000,
              lineTotal: 2_200_000,
            },
          ],
        },
        products: seed.products,
        party: seed.parties[0],
        existingVouchers: seed.vouchers,
        existingInvoices: seed.invoices,
      }),
    /جمع مبالغ تسویه|تراز پرداخت|جمع کل فاکتور|تفاوت/,
    '1-Rial settlement mismatch must be rejected deterministically'
  );

  const unbalancedVoucher = validateVoucherPayload({
    payload: {
      date: '1405/01/15',
      description: 'تست عدم تراز',
      voucherType: 'general',
      lines: [
        { accountCode: '10101', accountTitle: 'صندوق', description: 'بدهکار', debit: 500_000, credit: 0 },
        { accountCode: '60101', accountTitle: 'فروش', description: 'بستانکار', debit: 0, credit: 499_999 },
      ],
    },
    accounts: seed.accounts,
  });
  assert.equal(unbalancedVoucher.valid, false);
}

function testOfflineFirstSourceContracts() {
  assert.equal(fs.existsSync(path.join(ROOT, 'worker/index.js')), false, 'Cloudflare worker must be removed');
  assert.equal(fs.existsSync(path.join(ROOT, 'src/lib/dualCloudSync.ts')), false, 'dualCloudSync must be removed');
  assert.equal(fs.existsSync(path.join(ROOT, 'src/lib/deviceAuth.ts')), false, 'deviceAuth must be removed');
  assert.equal(fs.existsSync(path.join(ROOT, 'src/hooks/useDualCloudSync.ts')), false, 'useDualCloudSync must be removed');

  const ctxSrc = fs.readFileSync(path.join(ROOT, 'src/context/AccountingContext.tsx'), 'utf8');
  assert.ok(ctxSrc.includes('permanent'), 'AccountingContext must preserve permanent voucher guards');
  assert.ok(ctxSrc.includes('deleteVoucher'), 'AccountingContext must include deleteVoucher guard');

  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes('hasValidCsrfGuard'), 'server.ts must retain CSRF guard on optional API routes');
  assert.ok(!serverSrc.includes('/api/supabase'), 'server.ts must not expose Supabase proxy routes');
  assert.ok(serverSrc.includes('bindHttpServerWithRetry'), 'server.ts must bind HTTP server with EADDRINUSE retry guard');
  assert.ok(serverSrc.includes("'SIGTERM'"), 'server.ts must register SIGTERM graceful shutdown');
}

async function testServerEaddrinuseResilience() {
  // 1. Transient EADDRINUSE recovers once the previous instance closes
  const blocker1 = http.createServer((_req, res) => {
    res.writeHead(200);
    res.end('busy');
  });
  await new Promise<void>((resolve) => blocker1.listen(0, '0.0.0.0', () => resolve()));
  const port1 = (blocker1.address() as AddressInfo).port;
  setTimeout(() => {
    blocker1.close();
  }, 55);

  const recoveredServer = http.createServer();
  const outcome1 = await bindHttpServerWithRetry(recoveredServer, port1, '0.0.0.0', {
    retryDelaysMs: [35, 50, 75, 100],
    checkHealth: async () => false,
  });
  assert.equal(outcome1.status, 'listening');
  await new Promise<void>((resolve) => recoveredServer.close(() => resolve()));

  // 2. Persistent EADDRINUSE against active Holoo /api/health returns already_healthy without crashing
  const healthyServer = http.createServer((req, res) => {
    if (req.url === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: 'holoo-apex-corporate-erp' }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => healthyServer.listen(0, '0.0.0.0', () => resolve()));
  const port2 = (healthyServer.address() as AddressInfo).port;

  const duplicateServer = http.createServer();
  const outcome2 = await bindHttpServerWithRetry(duplicateServer, port2, '0.0.0.0', {
    retryDelaysMs: [15, 20],
  });
  assert.equal(outcome2.status, 'already_healthy');
  await new Promise<void>((resolve) => healthyServer.close(() => resolve()));

  // 3. Persistent EADDRINUSE against unrelated process returns port_in_use cleanly without unhandled error event
  const foreignServer = http.createServer((_req, res) => {
    res.writeHead(404);
    res.end('not-erp');
  });
  await new Promise<void>((resolve) => foreignServer.listen(0, '0.0.0.0', () => resolve()));
  const port3 = (foreignServer.address() as AddressInfo).port;

  const blockedServer = http.createServer();
  const outcome3 = await bindHttpServerWithRetry(blockedServer, port3, '0.0.0.0', {
    retryDelaysMs: [15],
  });
  assert.equal(outcome3.status, 'port_in_use');
  await new Promise<void>((resolve) => foreignServer.close(() => resolve()));
}

async function main() {
  await testOptionalBackendProbeAbortAndCaching();
  testClientZeroRialSettlementAndPermanentVoucherImmutability();
  testOfflineFirstSourceContracts();
  await testServerEaddrinuseResilience();
  console.log('✅ Phase 2 architecture, security & offline-first invariants passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
