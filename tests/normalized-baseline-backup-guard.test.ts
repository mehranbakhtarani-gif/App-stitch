import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const operationalDbSource = fs.readFileSync(
  path.join(root, 'src/lib/operationalDb.ts'),
  'utf8'
);
const accountingContextSource = fs.readFileSync(
  path.join(root, 'src/context/AccountingContext.tsx'),
  'utf8'
);
const backupGuardianSource = fs.readFileSync(
  path.join(root, 'src/components/BackupGuardianBadge.tsx'),
  'utf8'
);

const contentAuditSource = fs.readFileSync(path.join(root, 'public/safety-backup-content-audit.html'), 'utf8');

test('read-only content audit canonicalizes object keys and JSON-compatible undefined values', () => {
  assert.ok(contentAuditSource.includes('Object.keys(value).sort()'));
  assert.ok(contentAuditSource.includes("v===undefined||typeof v==='function'||typeof v==='symbol'?null:canonicalValue(v)"));
  assert.ok(contentAuditSource.includes('function canonicalJson(value){return JSON.stringify(canonicalValue(value));}'));
});

test('read-only content audit compares local sync hashes and reports only aggregate counts', () => {
  assert.ok(contentAuditSource.includes('function assessLocalSyncState(snapshot,syncState)'));
  assert.ok(contentAuditSource.includes('knownMatched,knownChanged,localOnlyIgnored,localOnlyUnignored,missingKnown'));
  assert.ok(contentAuditSource.includes('const byCollection={}'));
  assert.ok(contentAuditSource.includes('byCollection[collection].knownChanged++'));
  assert.ok(contentAuditSource.includes("$('syncBreakdown').innerHTML"));
  assert.ok(contentAuditSource.includes('recordIdsIncluded:false'));
  assert.ok(contentAuditSource.includes('rawAccountingPayloadsIncluded:false'));
});
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
  } catch (error) {
    console.error(`  FAIL  ${name}`);
    throw error;
  }
}

console.log('\\n[Test Suite] Normalized baseline pre-import backup guard\\n');

test('dual cloud sync hook is completely removed for standalone offline-first PWA', () => {
  assert.equal(fs.existsSync(path.join(root, 'src/hooks/useDualCloudSync.ts')), false);
});

test('safety backup retention is bounded and preserves the selected source during restore', () => {
  assert.ok(operationalDbSource.includes('MAX_PRE_UPDATE_SAFETY_BACKUPS = 12'));
  assert.ok(operationalDbSource.includes('options: { preserveIds?: string[] } = {}'));
  assert.ok(operationalDbSource.includes('const protectedIds = new Set([rec.id, ...(options.preserveIds || [])])'));
  assert.ok(operationalDbSource.includes('store.delete(row.id)'));
  assert.ok(operationalDbSource.includes("db!.transaction(['preUpdateBackups'], 'readwrite')"));
});

test('safety restore validates schema, checksum, essential collections, and pending outbox before import', () => {
  const restoreStart = accountingContextSource.indexOf('const restorePreUpdateSafetyBackup');
  const restoreEnd = accountingContextSource.indexOf('const removeLocalSnapshot', restoreStart);
  const restoreSource = accountingContextSource.slice(restoreStart, restoreEnd);
  assert.ok(restoreStart >= 0 && restoreEnd > restoreStart);
  assert.ok(restoreSource.includes('selected.schemaVersion !== OP_DB_VERSION'));
  assert.ok(restoreSource.includes('computeSnapshotSha256Hex(selected.snapshotJson)'));
  assert.ok(restoreSource.includes('actualHash !== selected.sha256'));
  assert.ok(restoreSource.includes('!Array.isArray(parsed.accounts)'));
  assert.ok(restoreSource.includes('!Array.isArray(parsed.vouchers)'));
  assert.ok(restoreSource.includes('dbStats.pendingOutboxCount > 0'));
  assert.ok(restoreSource.indexOf('dbStats.pendingOutboxCount > 0') < restoreSource.indexOf('importBackupJson(selected.snapshotJson)'));
});

test('restore protects and readback-verifies the current local snapshot before applying the selected backup', () => {
  const restoreStart = accountingContextSource.indexOf('const restorePreUpdateSafetyBackup');
  const restoreEnd = accountingContextSource.indexOf('const removeLocalSnapshot', restoreStart);
  const restoreSource = accountingContextSource.slice(restoreStart, restoreEnd);
  const save = restoreSource.indexOf('await savePreUpdateSafetyBackup(currentBackup,');
  const readback = restoreSource.indexOf('await listPreUpdateSafetyBackups()', save);
  const verify = restoreSource.indexOf('persistedCurrent.snapshotJson !== currentSnapshotJson', readback);
  const apply = restoreSource.indexOf('importBackupJson(selected.snapshotJson)');
  assert.ok(save >= 0);
  assert.ok(readback > save);
  assert.ok(verify > readback);
  assert.ok(apply > verify);
  assert.ok(restoreSource.includes("reason: 'manual_guard'"));
  assert.ok(restoreSource.includes('preserveIds: [selected.id]'));
});

test('safety backup manager requires explicit confirmation and renders metadata only', () => {
  assert.ok(backupGuardianSource.includes('requestFinancialConfirm('));
  assert.ok(backupGuardianSource.includes('listPreUpdateSafetyBackups()'));
  assert.ok(backupGuardianSource.includes('handleRestoreSafetyBackup'));
  assert.ok(!backupGuardianSource.includes('backup.snapshotJson'));
  assert.ok(!backupGuardianSource.includes('backup.sha256'));
});
console.log('\\nAll normalized baseline backup guard tests passed.\\n');
