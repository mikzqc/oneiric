import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '../db/database';
import {
  prospectiveMemoryService,
  EXAMPLE_PROSPECTIVE_TARGETS,
} from '../services/prospectiveMemoryService';
import { backupService } from '../services/backupService';
import { syncService } from '../services/syncService';
import { tombstoneService } from '../utils/tombstones';

describe('Prospective Memory Training Service', () => {
  beforeEach(async () => {
    await db.prospectiveTargets.clear();
    await db.dreams.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('creates and retrieves targets by date with validation', async () => {
    await expect(
      prospectiveMemoryService.createTarget({
        date: '2026-12-09',
        trigger: '   ',
        action: 'Touch my left ear.',
      })
    ).rejects.toThrow('Trigger cannot be empty.');

    await expect(
      prospectiveMemoryService.createTarget({
        date: '2026-12-09',
        trigger: 'When someone says my name',
        action: '   ',
      })
    ).rejects.toThrow('Intended action cannot be empty.');

    const t1 = await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'When I take my first bite of lunch',
      action: 'Touch my left ear.',
      notes: 'Focus on physical sensation.',
    });

    const t2 = await prospectiveMemoryService.createTarget({
      date: '2026-12-08',
      trigger: 'When I enter my house',
      action: 'Snap my fingers.',
    });

    const dec9 = await prospectiveMemoryService.getTargetsByDate('2026-12-09');
    expect(dec9).toHaveLength(1);
    expect(dec9[0].id).toBe(t1.id);
    expect(dec9[0].status).toBe('pending');
    expect(dec9[0].notes).toBe('Focus on physical sensation.');

    const all = await prospectiveMemoryService.getAllTargets();
    expect(all).toHaveLength(2);
    expect(all[0].id).toBe(t1.id);
    expect(all[1].id).toBe(t2.id);
  });

  it('updates target fields and completion status', async () => {
    const target = await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'When I brush my teeth',
      action: 'Remember the word "lucidity".',
    });

    const completed = await prospectiveMemoryService.setTargetStatus(target.id, 'completed');
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).toBeDefined();

    const missed = await prospectiveMemoryService.setTargetStatus(target.id, 'missed');
    expect(missed.status).toBe('missed');
    expect(missed.completedAt).toBeDefined();

    const notOccurred = await prospectiveMemoryService.setTargetStatus(target.id, 'not_occurred');
    expect(notOccurred.status).toBe('not_occurred');
    expect(notOccurred.completedAt).toBeDefined();

    const reset = await prospectiveMemoryService.setTargetStatus(target.id, 'pending');
    expect(reset.status).toBe('pending');
    expect(reset.completedAt).toBeUndefined();

    const edited = await prospectiveMemoryService.updateTarget(target.id, {
      trigger: 'When I brush my teeth at night',
      action: 'Perform a finger-count reality check.',
    });
    expect(edited.trigger).toBe('When I brush my teeth at night');
    expect(edited.action).toBe('Perform a finger-count reality check.');
  });

  it('deletes a target and records a tombstone', async () => {
    const target = await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'When someone says my name',
      action: 'Count backwards from 10.',
    });

    await prospectiveMemoryService.deleteTarget(target.id);
    const remaining = await prospectiveMemoryService.getTargetsByDate('2026-12-09');
    expect(remaining).toHaveLength(0);
    expect(tombstoneService.getDeletionTimestamp(target.id)).not.toBeNull();
  });

  it('resets daily statuses without losing target definitions', async () => {
    const t1 = await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'Trigger A',
      action: 'Action A',
    });
    const t2 = await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'Trigger B',
      action: 'Action B',
    });

    await prospectiveMemoryService.setTargetStatus(t1.id, 'completed');
    await prospectiveMemoryService.setTargetStatus(t2.id, 'missed');

    const reset = await prospectiveMemoryService.resetDayStatuses('2026-12-09');
    expect(reset).toHaveLength(2);
    expect(reset.every((t) => t.status === 'pending' && t.completedAt === undefined)).toBe(true);
  });

  it('loads starter examples when DB is empty and generates non-repeating fresh sets on subsequent days', async () => {
    // Day 1 (empty DB): loads the 4 classic starter examples
    const day1Set = await prospectiveMemoryService.generateFreshSetForDate('2026-12-08', 4);
    expect(day1Set).toHaveLength(4);
    expect(day1Set.map((t) => t.trigger)).toEqual(
      EXAMPLE_PROSPECTIVE_TARGETS.map((e) => e.trigger)
    );
    await prospectiveMemoryService.setTargetStatus(day1Set[0].id, 'completed');

    // Day 2 (prior history exists): immediately generates a fresh set excluding Day 1's triggers
    const day2Set = await prospectiveMemoryService.generateFreshSetForDate('2026-12-09', 4);
    expect(day2Set).toHaveLength(4);
    const day1Triggers = new Set(day1Set.map((t) => t.trigger.trim().toLowerCase()));
    for (const target of day2Set) {
      expect(day1Triggers.has(target.trigger.trim().toLowerCase())).toBe(false);
    }

    // Regenerating on Day 2 excludes both Day 1 and current Day 2 triggers
    const day2Regen = await prospectiveMemoryService.generateFreshSetForDate('2026-12-09', 4);
    expect(day2Regen).toHaveLength(4);
    const day2Triggers = new Set(day2Set.map((t) => t.trigger.trim().toLowerCase()));
    for (const target of day2Regen) {
      expect(day1Triggers.has(target.trigger.trim().toLowerCase())).toBe(false);
      expect(day2Triggers.has(target.trigger.trim().toLowerCase())).toBe(false);
    }

    // Day 1's historical record is untouched
    const day1After = await prospectiveMemoryService.getTargetsByDate('2026-12-08');
    expect(day1After).toHaveLength(4);
    expect(day1After[0].status).toBe('completed');
  });

  it('computes accurate daily and historical completion statistics', async () => {
    const d1t1 = await prospectiveMemoryService.createTarget({
      date: '2026-12-08',
      trigger: 'T1',
      action: 'A1',
    });
    const d1t2 = await prospectiveMemoryService.createTarget({
      date: '2026-12-08',
      trigger: 'T2',
      action: 'A2',
    });
    await prospectiveMemoryService.setTargetStatus(d1t1.id, 'completed');
    await prospectiveMemoryService.setTargetStatus(d1t2.id, 'missed');

    const d2t1 = await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'T3',
      action: 'A3',
    });
    await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'T4',
      action: 'A4',
    });
    await prospectiveMemoryService.setTargetStatus(d2t1.id, 'completed');

    const stats = await prospectiveMemoryService.getStatistics('2026-12-09');
    expect(stats.todayTotal).toBe(2);
    expect(stats.todayCompleted).toBe(1);
    expect(stats.todayPending).toBe(1);
    expect(stats.todayMissed).toBe(0);
    expect(stats.todayRate).toBe(50);

    // Historical: 2 completed, 1 missed, 1 pending => 3 resolved => 67%
    expect(stats.historicalTotal).toBe(4);
    expect(stats.historicalCompleted).toBe(2);
    expect(stats.historicalMissed).toBe(1);
    expect(stats.historicalResolved).toBe(3);
    expect(stats.historicalRate).toBe(67);
    expect(stats.daysPracticed).toBe(2);
    expect(stats.recentDays[0].date).toBe('2026-12-09');
    expect(stats.recentDays[1].date).toBe('2026-12-08');
  });

  it('persists prospective targets through encrypted backup export and import', async () => {
    const target = await prospectiveMemoryService.createTarget({
      date: '2026-12-09',
      trigger: 'When I enter my house',
      action: 'Snap my fingers.',
    });
    await prospectiveMemoryService.setTargetStatus(target.id, 'completed');

    const encrypted = await backupService.exportEncryptedBackup('test-passphrase-123');
    await db.prospectiveTargets.clear();

    const decryptedValidation = await backupService.decryptAndValidateEncryptedBackup(
      encrypted,
      'test-passphrase-123'
    );
    expect(decryptedValidation.valid).toBe(true);
    expect(decryptedValidation.stats?.prospectiveTargetCount).toBe(1);

    await backupService.importData(decryptedValidation.data!, 'replace');
    const restored = await prospectiveMemoryService.getTargetsByDate('2026-12-09');
    expect(restored).toHaveLength(1);
    expect(restored[0].trigger).toBe('When I enter my house');
    expect(restored[0].status).toBe('completed');
  });

  it('syncs prospective targets, status updates, and tombstones across devices via syncService', async () => {
    const cloudStore: Record<string, unknown> = {};
    globalThis.fetch = vi.fn().mockImplementation(async (url: string, options?: RequestInit) => {
      const method = options?.method || 'GET';
      if (method === 'POST') {
        const id = 'pm-vault-123';
        cloudStore[id] = JSON.parse(options?.body as string);
        return { ok: true, status: 201, json: async () => ({ id }) };
      }
      if (method === 'GET') {
        const id = url.includes('id=')
          ? new URL(url, 'http://localhost').searchParams.get('id') || ''
          : url.split('/').pop() || '';
        if (!cloudStore[id]) {
          return { ok: false, status: 404, json: async () => ({}) };
        }
        return { ok: true, status: 200, json: async () => cloudStore[id] };
      }
      if (method === 'PUT') {
        const id = url.includes('id=')
          ? new URL(url, 'http://localhost').searchParams.get('id') || ''
          : url.split('/').pop() || '';
        cloudStore[id] = JSON.parse(options?.body as string);
        return { ok: true, status: 200, json: async () => ({ status: 0 }) };
      }
      return { ok: false, status: 400 };
    }) as unknown as typeof fetch;

    // Device A creates two targets and initializes a sync vault
    const t1 = await prospectiveMemoryService.createTarget({
      date: '2026-12-14',
      trigger: 'When I take my first bite of lunch',
      action: 'Touch my left ear.',
    });
    const t2 = await prospectiveMemoryService.createTarget({
      date: '2026-12-14',
      trigger: 'When someone says my name',
      action: 'Count backwards from 10.',
    });

    const { unifiedKey } = await syncService.createVault({
      passphrase: 'prospective-memory-sync-passphrase-123',
      deviceName: 'Device A',
    });

    // Save Device A credentials & clear local state to simulate Device B
    const deviceACreds = localStorage.getItem('oneiric_sync_vault');
    const deviceATombstones = localStorage.getItem('oneiric_tombstones');
    await db.prospectiveTargets.clear();
    localStorage.clear();

    // Device B connects to the vault and receives both targets
    const connectRes = await syncService.connectVault(unifiedKey, undefined, 'Device B');
    expect(connectRes.success).toBe(true);
    expect(connectRes.newProspectiveTargetsCount).toBe(2);

    const onDeviceB = await prospectiveMemoryService.getTargetsByDate('2026-12-14');
    expect(onDeviceB).toHaveLength(2);

    // Device B marks t1 completed, creates a new target t3, and deletes t2
    await new Promise((r) => setTimeout(r, 10));
    await prospectiveMemoryService.setTargetStatus(t1.id, 'completed');
    const t3 = await prospectiveMemoryService.createTarget({
      date: '2026-12-14',
      trigger: 'When I enter my house',
      action: 'Snap my fingers.',
    });
    await prospectiveMemoryService.deleteTarget(t2.id);

    const bSyncRes = await syncService.syncNow();
    expect(bSyncRes.success).toBe(true);

    // Switch back to Device A's local state (still has t1 pending and t2 present)
    await db.prospectiveTargets.clear();
    await db.prospectiveTargets.bulkAdd([t1, t2]);
    localStorage.clear();
    if (deviceACreds) localStorage.setItem('oneiric_sync_vault', deviceACreds);
    if (deviceATombstones) localStorage.setItem('oneiric_tombstones', deviceATombstones);

    // Device A syncs and receives t1=completed, t3 added, and t2 deleted
    const aSyncRes = await syncService.syncNow();
    expect(aSyncRes.success).toBe(true);
    expect(aSyncRes.newProspectiveTargetsCount).toBe(1);

    const onDeviceAAfter = await prospectiveMemoryService.getTargetsByDate('2026-12-14');
    expect(onDeviceAAfter.map((t) => t.id).sort()).toEqual([t1.id, t3.id].sort());
    expect(onDeviceAAfter.find((t) => t.id === t1.id)?.status).toBe('completed');
    expect(onDeviceAAfter.find((t) => t.id === t2.id)).toBeUndefined();
  });
});
