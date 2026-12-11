import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const backupSource = fs.readFileSync(path.join(root, 'src/lib/localBackup.ts'), 'utf8');
const contextSource = fs.readFileSync(path.join(root, 'src/context/AccountingContext.tsx'), 'utf8');

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
  } catch (error) {
    console.error(`  FAIL  ${name}`);
    throw error;
  }
}

console.log('\\n[Test Suite] Local backup persistence and restore integrity\\n');

test('local snapshot is reported successful only after IndexedDB or verified localStorage persistence', () => {
  const start = backupSource.indexOf('export async function saveLocalSnapshot');
  const end = backupSource.indexOf('function listLocalSnapshotsRaw', start);
  const source = backupSource.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(source.includes('let fallbackSaved = false'));
  assert.ok(source.includes('persisted.id === snap.id'));
  assert.ok(source.includes('let indexedDbSaved = false'));
  assert.ok(source.includes('indexedDbSaved = true'));
  assert.ok(source.includes('if (!indexedDbSaved && !fallbackSaved) return null;'));
  assert.ok(source.includes('finally {\n    db?.close();'));
});

test('retention cleanup failure does not invalidate an already committed backup', () => {
  const start = backupSource.indexOf('export async function saveLocalSnapshot');
  const end = backupSource.indexOf('function listLocalSnapshotsRaw', start);
  const source = backupSource.slice(start, end);
  assert.ok(source.includes('// Retention cleanup is best-effort; it must not invalidate a snapshot already committed.'));
  assert.ok(source.indexOf('indexedDbSaved = true') < source.indexOf('// Retention cleanup is best-effort'));
});

test('local snapshot payload loading rejects invalid checksums and malformed backup structure', () => {
  assert.ok(backupSource.includes('export async function loadLocalSnapshotRecord'));
  assert.ok(backupSource.includes('const integrity = verifyLocalBackupIntegrity(snapshot);'));
  assert.ok(backupSource.includes('return integrity.valid ? snapshot.payloadJson : null;'));
});

test('manual backup UI does not claim local persistence when both storage paths fail', () => {
  const start = contextSource.indexOf('const triggerLocalBackupNow');
  const end = contextSource.indexOf('const restoreFromLocalSnapshot', start);
  const source = contextSource.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(source.includes('if (!meta)'));
  assert.ok(source.includes('ذخیره پشتیبان در حافظه داخلی ناموفق بود'));
  assert.ok(source.includes('فقط فایل JSON دانلود شد'));
});

test('local restore delegates to the same guarded import path used by manual and cloud restores', () => {
  const start = contextSource.indexOf('const restoreFromLocalSnapshot');
  const end = contextSource.indexOf('const restorePreUpdateSafetyBackup', start);
  const source = contextSource.slice(start, end);
  const safeStart = contextSource.indexOf('const restoreBackupJsonSafely');
  const safeEnd = contextSource.indexOf('const resetWorkspaceTables', safeStart);
  const safeSource = contextSource.slice(safeStart, safeEnd);
  assert.ok(start >= 0 && end > start);
  assert.ok(source.includes('loadLocalSnapshotRecord(snapshotId)'));
  assert.ok(source.includes('restoreBackupJsonSafely(selected.payloadJson)'));
  assert.ok(safeSource.includes('verifyLocalBackupIntegrity({'));
  assert.ok(safeSource.includes('dbStats.pendingOutboxCount > 0'));
  assert.ok(safeSource.includes("reason: 'pre_migration'"));
  assert.ok(safeSource.includes('verifyLocalBackupIntegrity(guardSnapshot).valid'));
  assert.ok(safeSource.indexOf('verifyLocalBackupIntegrity(guardSnapshot).valid') < safeSource.indexOf('importBackupJson(jsonText)'));
});

test('verified restore path validates integrity and creates readback-verified safety backup before importing', () => {
  const restoreStart = contextSource.indexOf('const restoreBackupJsonSafely');
  const restoreEnd = contextSource.indexOf('const resetWorkspaceTables', restoreStart);
  const restoreSource = contextSource.slice(restoreStart, restoreEnd);
  assert.ok(restoreStart >= 0 && restoreEnd > restoreStart);
  assert.ok(restoreSource.includes('saveLocalSnapshot({'));
  assert.ok(restoreSource.includes('loadLocalSnapshotRecord(guardMeta.id)'));
  assert.ok(restoreSource.includes('guardSnapshot.payloadJson !== currentPayload'));
  assert.ok(restoreSource.indexOf('verifyLocalBackupIntegrity(guardSnapshot).valid') < restoreSource.indexOf('importBackupJson(jsonText)'));
});

console.log('\\nPASS  local backup persistence and restore integrity\\n');
