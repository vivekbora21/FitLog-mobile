// Keeps this a plain unit test of the queue module's own logic (no full RN rendering
// environment): the native-touching bits it depends on (persistence, connectivity,
// and the API layer) are replaced with simple in-memory/test doubles below.
//
// jest.mock calls are hoisted above these imports by babel-plugin-jest-hoist, so
// declaring them after the imports (for import/first-friendly ordering) is safe.
import { kv } from '../kv';
import { api } from '../../api/client';
import {
  isStuckSyncing,
  processQueue,
  setOfflineQueueUser,
  type QueuedOperation,
} from '../offlineQueue';

jest.mock('../kv', () => {
  const store = new Map<string, string>();
  return {
    kv: {
      get: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
      set: (key: string, value: string) => {
        store.set(key, value);
      },
      remove: (key: string) => {
        store.delete(key);
      },
    },
  };
});

jest.mock('@tanstack/react-query', () => ({
  onlineManager: {
    isOnline: () => true,
    subscribe: () => () => {},
  },
}));

jest.mock('../../api/client', () => {
  class ApiError extends Error {
    status: number;
    data: unknown;
    constructor(message: string, status: number, data: unknown = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.data = data;
    }
  }
  return {
    ApiError,
    api: {
      createWorkoutSession: jest.fn(),
      addMeal: jest.fn(),
      logWeight: jest.fn(),
    },
  };
});

const USER_A_KEY = 'fitlog_offline_queue_v1_userA';
const ANONYMOUS_KEY = 'fitlog_offline_queue_v1_anonymous';

function baseOp(overrides: Partial<QueuedOperation> = {}): QueuedOperation {
  return {
    id: 'op1',
    type: 'weight',
    payload: { date: '2026-01-01', weight_kg: 80 },
    label: 'Weigh-in · 2026-01-01',
    status: 'pending',
    attempts: 0,
    createdAt: 1,
    updatedAt: 1,
    nextAttemptAt: 0,
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  [USER_A_KEY, ANONYMOUS_KEY].forEach((key) => kv.remove(key));
  setOfflineQueueUser(null);
});

describe('processQueue — queue-key capture', () => {
  it('removes a synced item from the queue key that was active when the pass started, even if the user logs out mid-request', async () => {
    setOfflineQueueUser('userA');
    kv.set(USER_A_KEY, JSON.stringify([baseOp()]));

    let resolveLogWeight!: (value: unknown) => void;
    (api.logWeight as jest.Mock).mockImplementation(
      () => new Promise((resolve) => { resolveLogWeight = resolve; })
    );

    const pass = processQueue();

    // Simulates logout() firing while submitOperation's await is still in flight —
    // this flips the module-level "current user" the queue key is derived from.
    setOfflineQueueUser(null);

    resolveLogWeight({});
    await pass;

    // The item must be gone from userA's queue — not left behind at status 'syncing'
    // forever just because the active user changed mid-request.
    expect(JSON.parse(kv.get(USER_A_KEY) || '[]')).toEqual([]);
    // And it must not have been written into the post-logout ("anonymous") queue either.
    expect(kv.get(ANONYMOUS_KEY)).toBeNull();
  });

  it('marks the item failed (under the original key) when the submit rejects with a permanent error, even across a mid-request logout', async () => {
    setOfflineQueueUser('userA');
    kv.set(USER_A_KEY, JSON.stringify([baseOp()]));

    const { ApiError } = jest.requireMock('../../api/client');
    let rejectLogWeight!: (err: unknown) => void;
    (api.logWeight as jest.Mock).mockImplementation(
      () => new Promise((_resolve, reject) => { rejectLogWeight = reject; })
    );

    const pass = processQueue();
    setOfflineQueueUser(null);
    rejectLogWeight(new ApiError('Invalid weight', 422, {}));
    await pass;

    const items = JSON.parse(kv.get(USER_A_KEY) || '[]');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ status: 'failed', lastError: 'Invalid weight' });
    expect(kv.get(ANONYMOUS_KEY)).toBeNull();
  });
});

describe('isStuckSyncing', () => {
  it('is false for a non-syncing item regardless of age', () => {
    expect(isStuckSyncing(baseOp({ status: 'pending', updatedAt: Date.now() - 10 * 60_000 }))).toBe(false);
  });

  it('is false for a syncing item that only just started', () => {
    expect(isStuckSyncing(baseOp({ status: 'syncing', updatedAt: Date.now() }))).toBe(false);
  });

  it('is true for a syncing item stuck well past the recovery threshold', () => {
    expect(isStuckSyncing(baseOp({ status: 'syncing', updatedAt: Date.now() - 5 * 60_000 }))).toBe(true);
  });
});
