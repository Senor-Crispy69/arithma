import { beforeEach, describe, expect, it } from 'vitest';
import type { SessionRecord } from '../engine/types';
import {
  clearSyncQueue,
  EMPTY_SYNC_QUEUE,
  enqueueRunInQueue,
  friendStatusUpdatePayload,
  fromCloudRunRow,
  readSyncQueue,
  saveSyncQueue,
  SYNC_QUEUE_KEY,
  toCloudRunRow,
} from './cloudSync';

describe('cloudSync helpers', () => {
  beforeEach(() => localStorage.clear());

  it('persists and dedupes runs in the offline sync queue', () => {
    const runA: SessionRecord = {
      id: 'sprint-1',
      mode: 'sprint',
      startedAt: '2026-12-30T16:00:00.000Z',
      durationMs: 30_000,
      configLabel: '30s • + − × ÷ • Standard',
      solvedCount: 12,
      avgMs: 2500,
      isPB: true,
    };
    let q = enqueueRunInQueue(EMPTY_SYNC_QUEUE, runA, '2026-12-30T16:00:05.000Z');
    q = enqueueRunInQueue(q, { ...runA, solvedCount: 13 }, '2026-12-30T16:00:06.000Z');
    expect(saveSyncQueue(q)).toBe(true);
    const loaded = readSyncQueue();
    expect(loaded.runs).toHaveLength(1);
    expect(loaded.runs[0]?.solvedCount).toBe(13);
    expect(loaded.stateDirty).toBe(true);
    expect(localStorage.getItem(SYNC_QUEUE_KEY)).toBeTruthy();
    clearSyncQueue();
    expect(readSyncQueue().runs).toHaveLength(0);
  });

  it('maps eligible runs and marks spoofed/ineligible runs incomplete for private sync', () => {
    const now = Date.parse('2026-12-30T17:00:00.000Z');
    const valid: SessionRecord = {
      id: 'sprint-ok',
      mode: 'sprint',
      startedAt: '2026-12-30T16:55:00.000Z',
      durationMs: 30_000,
      configLabel: '30s • + − × ÷ • Standard',
      solvedCount: 10,
      avgMs: 3000,
      isPB: true,
      xp: 45,
    };
    const row = toCloudRunRow('user-1', valid, now);
    expect(row.incomplete).toBe(false);
    expect(row.duration_seconds).toBe(30);
    expect(row.preset).toBe('Standard');
    expect(fromCloudRunRow(row)).toMatchObject({
      id: 'sprint-ok',
      mode: 'sprint',
      durationMs: 30_000,
      solvedCount: 10,
      isPB: true,
    });

    const ineligible = toCloudRunRow(
      'user-1',
      { ...valid, id: 'sprint-fast', solvedCount: 500, avgMs: 60 },
      now,
    );
    expect(ineligible.incomplete).toBe(true);
  });

  it('builds status-only payloads for friend request updates (0002 grants compliance)', () => {
    expect(friendStatusUpdatePayload('accepted')).toEqual({ status: 'accepted' });
    expect(Object.keys(friendStatusUpdatePayload('accepted'))).toEqual(['status']);
    expect(Object.keys(friendStatusUpdatePayload('blocked'))).toEqual(['status']);
  });
});
