import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeMeshReconnectDelayMs,
  isMeshChunkEnvelope,
  MESH_CHUNK_THRESHOLD_BYTES,
  MESH_SCTP_CHUNK_SIZE,
  MeshChunkReassembler,
  sendWithMeshChunking,
  type MeshWireMessage,
} from '../src/lib/p2pMeshSync';
import {
  compressBackupJsonGzip,
  decompressBackupJsonGzip,
  GZIP_BACKUP_PREFIX,
  MAX_SYNC_CLOSE_LOCALSTORAGE_BYTES,
} from '../src/lib/localBackup';
import { HardwareBarcodeWedgeDetector } from '../src/hooks/useHardwareBarcodeScanner';
import { PAPER_SIZE_LABELS } from '../src/lib/invoiceSettings';

const ROOT = process.cwd();

async function testWebRtcChunkingBackpressureAndReassembly() {
  const largeSnapshot = JSON.stringify({
    vouchers: Array.from({ length: 800 }, (_, i) => ({
      id: `v-${i}`,
      voucherNumber: i + 1,
      description: `سند حسابداری تست قطعه‌بندی شماره ${i + 1}`,
      totalDebit: 1_500_000,
      totalCredit: 1_500_000,
    })),
  });
  assert.ok(largeSnapshot.length > MESH_CHUNK_THRESHOLD_BYTES, 'Test snapshot must exceed chunking threshold');

  const bigEnvelope = {
    type: 'mesh:state_payload',
    fromPeerId: 'holoo-mesh-mehran-laptop',
    authTag: 'tag123',
    updatedAt: new Date().toISOString(),
    payloadHash: 'hash123',
    vectorClock: { 'holoo-mesh-mehran-laptop': 10 },
    snapshotJson: largeSnapshot,
    nonce: 'nonce-abc',
    sentAt: Date.now(),
    mac: 'mac-xyz',
  } as unknown as MeshWireMessage;

  const sentFrames: unknown[] = [];
  const fakeDc = { bufferedAmount: 0 };
  let sendCount = 0;
  const fakeConn = {
    open: true,
    dataChannel: fakeDc,
    send(payload: unknown) {
      sentFrames.push(payload);
      sendCount += 1;
      // Simulate brief backpressure on chunk #2 then drain on next tick
      if (sendCount === 2) {
        fakeDc.bufferedAmount = 900_000;
        setTimeout(() => {
          fakeDc.bufferedAmount = 0;
        }, 15);
      }
    },
  };

  const result = await sendWithMeshChunking(fakeConn, bigEnvelope, {
    chunkSize: MESH_SCTP_CHUNK_SIZE,
    backpressurePollMs: 10,
  });
  assert.equal(result.chunked, true, 'Large envelope must be sent in SCTP-safe chunks');
  assert.ok(result.chunkCount >= 3, 'Large envelope must span multiple 32KB chunks');
  assert.equal(sentFrames.length, result.chunkCount);

  // Reassemble out-of-order chunks and verify exact equality
  const reassembler = new MeshChunkReassembler();
  const shuffled = [...sentFrames].reverse();
  let completedPayload: unknown = null;
  for (const frame of shuffled) {
    assert.equal(isMeshChunkEnvelope(frame), true, 'Every frame must be a valid MeshChunkEnvelope');
    const step = reassembler.ingest('holoo-mesh-mehran-laptop', frame as Parameters<MeshChunkReassembler['ingest']>[1]);
    if (step.status === 'complete') {
      completedPayload = step.payload;
    } else {
      assert.equal(step.status, 'incomplete');
    }
  }
  assert.deepEqual(completedPayload, bigEnvelope, 'Reassembled envelope must match original byte-for-byte');
  assert.equal(reassembler.activeTransferCount, 0, 'Completed transfer buffer must be released from RAM');

  // Verify TTL eviction & oversized chunk rejection
  const oversized = reassembler.ingest('holoo-mesh-mehran-laptop', {
    type: 'mesh:chunk',
    transferId: 'evil-big',
    index: 0,
    totalChunks: 2,
    totalBytes: 999_999_999,
    data: 'abc',
  });
  assert.equal(oversized.status, 'rejected');

  // Verify small control messages bypass chunking cleanly
  const smallFrames: unknown[] = [];
  const smallRes = await sendWithMeshChunking(
    {
      open: true,
      send: (p) => {
        smallFrames.push(p);
      },
    },
    {
      type: 'mesh:ack_confirm',
      fromPeerId: 'holoo-mesh-mehran-laptop',
      authTag: 'tag',
      receiptId: 'r1',
      nonce: 'n1',
      sentAt: Date.now(),
      mac: 'm1',
    } as unknown as MeshWireMessage
  );
  assert.equal(smallRes.chunked, false);
  assert.equal(smallFrames.length, 1);
}

function testReconnectBackoffWithJitter() {
  const d0 = computeMeshReconnectDelayMs(0, 3_000, 60_000, () => 0);
  const d1 = computeMeshReconnectDelayMs(1, 3_000, 60_000, () => 0);
  const d2 = computeMeshReconnectDelayMs(2, 3_000, 60_000, () => 0);
  const d10 = computeMeshReconnectDelayMs(10, 3_000, 60_000, () => 0);
  assert.equal(d0, 3_000);
  assert.equal(d1, 6_000);
  assert.equal(d2, 12_000);
  assert.equal(d10, 60_000, 'Reconnect delay must be capped at maxMs');

  const withJitter = computeMeshReconnectDelayMs(2, 3_000, 60_000, () => 0.5);
  assert.ok(withJitter > 12_000 && withJitter <= 14_000, 'Jitter must add bounded spread');
}

async function testGzipBackupRoundTrip() {
  const repeatedLedger = JSON.stringify({
    company: 'شرکت بازرگانی نخ اطلس‌ریس',
    entries: Array.from({ length: 300 }, (_, i) => ({
      id: `entry-${i}`,
      account: '10101',
      description: 'فروش نخ پنبه سوپر کامپکت نمره ۳۰/۱',
      debit: 25_000_000,
      credit: 0,
    })),
  });
  const compressed = await compressBackupJsonGzip(repeatedLedger);
  assert.equal(compressed.compressed, true, 'Repetitive accounting JSON must compress via CompressionStream gzip');
  assert.ok(compressed.data.startsWith(GZIP_BACKUP_PREFIX));
  assert.ok(compressed.data.length < repeatedLedger.length * 0.35, 'Gzip compression should shrink ledger JSON by >65%');
  const restored = await decompressBackupJsonGzip(compressed.data);
  assert.equal(restored, repeatedLedger, 'Gzip round-trip must restore exact UTF-8 Persian JSON');
}

function testHardwareBarcodeWedgeDetector() {
  const detector = new HardwareBarcodeWedgeDetector({ maxInterKeyMs: 55, minLength: 6 });

  // 1. Simulate USB HID scanner rapid burst (15ms per char) ending in Enter
  const barcode = '6260123456789';
  let t = 1000;
  for (const ch of barcode) {
    const r = detector.feedKey(ch, t);
    assert.equal(r.scannedCode, null);
    t += 15;
  }
  const done = detector.feedKey('Enter', t + 12);
  assert.equal(done.scannedCode, barcode, 'Rapid HID scanner burst must trigger exact barcode scan');
  assert.equal(done.consumedTerminator, true);

  // 2. Simulate normal human typing (160ms per char) — MUST NOT trigger scanner
  t = 5000;
  for (const ch of '12345678') {
    detector.feedKey(ch, t);
    t += 160;
  }
  const humanEnter = detector.feedKey('Enter', t + 150);
  assert.equal(humanEnter.scannedCode, null, 'Normal human typing speed must never be misclassified as a hardware scan');
}

function testPhase3SourceContracts() {
  // 1. Operational IndexedDB sync-state + persistent storage
  const opDbSrc = fs.readFileSync(path.join(ROOT, 'src/lib/operationalDb.ts'), 'utf8');
  assert.ok(opDbSrc.includes('export async function saveAccountingSyncStateIdb'), 'operationalDb must export saveAccountingSyncStateIdb');
  assert.ok(opDbSrc.includes('export async function loadAccountingSyncStateIdb'), 'operationalDb must export loadAccountingSyncStateIdb');
  assert.ok(opDbSrc.includes('export function ensurePersistentBrowserStorage'), 'operationalDb must export ensurePersistentBrowserStorage');

  // 2. Standalone P2P mesh visibility pause & zero dual-cloud sync hook
  assert.equal(fs.existsSync(path.join(ROOT, 'src/hooks/useDualCloudSync.ts')), false, 'useDualCloudSync must be removed');
  const meshSrc = fs.readFileSync(path.join(ROOT, 'src/hooks/useLocalFirstMeshSync.ts'), 'utf8');
  assert.ok(meshSrc.includes("document.visibilityState === 'visible'") || meshSrc.includes("document.visibilityState === 'hidden'"), 'useLocalFirstMeshSync must track tab visibility for sync coordination');

  // 3. ReportsView virtualization for large ledgers
  const reportsSrc = fs.readFileSync(path.join(ROOT, 'src/components/ReportsView.tsx'), 'utf8');
  assert.ok(reportsSrc.includes('ledgerVirtualList'), 'ReportsView must virtualize ledgerEntries');
  assert.ok(reportsSrc.includes('partyLedgerVirtualList'), 'ReportsView must virtualize partyLedgerEntries');
  assert.ok(reportsSrc.includes('invoiceProfitVirtualList'), 'ReportsView must virtualize invoiceProfitability');

  // 4. Thermal 80mm / 58mm @page CSS rules & InvoicesView wiring
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  assert.ok(cssSrc.includes('size: 80mm auto;'), 'src/index.css must define @page thermal80 size: 80mm auto');
  assert.ok(cssSrc.includes('size: 58mm auto;'), 'src/index.css must define @page thermal58 size: 58mm auto');
  assert.ok(PAPER_SIZE_LABELS.thermal_80mm && PAPER_SIZE_LABELS.thermal_58mm, 'invoiceSettings must support both 80mm and 58mm thermal sizes');

  const invSrc = fs.readFileSync(path.join(ROOT, 'src/components/InvoicesView.tsx'), 'utf8');
  assert.ok(invSrc.includes('useHardwareBarcodeScanner('), 'InvoicesView must wire global HID barcode scanner');
  assert.ok(invSrc.includes("html.dataset.printPaper = 'thermal-80mm'"), 'InvoicesView must apply thermal-80mm print attribute');
  assert.ok(invSrc.includes("html.dataset.printPaper = 'thermal-58mm'"), 'InvoicesView must apply thermal-58mm print attribute');

  // 5. localBackup localStorage quota ceiling
  assert.ok(MAX_SYNC_CLOSE_LOCALSTORAGE_BYTES <= 1024 * 1024, 'localStorage close-snapshot ceiling must stay safely under 1 MB');
}

async function main() {
  await testWebRtcChunkingBackpressureAndReassembly();
  testReconnectBackoffWithJitter();
  await testGzipBackupRoundTrip();
  testHardwareBarcodeWedgeDetector();
  testPhase3SourceContracts();
  console.log('✅ Phase 3 hardware, network, offline resilience & performance audit tests passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
