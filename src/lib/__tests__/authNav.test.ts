import type { User } from '../../types';
import { getFlag } from '../secureStore';
import { getPendingInviteToken, clearPendingInviteToken } from '../pendingInvite';
import { resolvePostAuthDestination, shouldRedirectToOnboarding } from '../authNav';

// jest.mock calls are hoisted above these imports by babel-plugin-jest-hoist, so
// declaring them after the imports (for import/first-friendly ordering) is safe.
jest.mock('../secureStore', () => ({
  getFlag: jest.fn(),
}));

jest.mock('../pendingInvite', () => ({
  getPendingInviteToken: jest.fn(),
  clearPendingInviteToken: jest.fn(),
}));

const mockGetFlag = getFlag as jest.Mock;
const mockGetPendingInviteToken = getPendingInviteToken as jest.Mock;
const mockClearPendingInviteToken = clearPendingInviteToken as jest.Mock;

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'u1',
    email: 'a@b.com',
    username: 'alex',
    first_name: 'Alex',
    last_name: 'Chen',
    full_name: 'Alex Chen',
    memberships: [],
    role: 'USER',
    profile: undefined,
    ...overrides,
  } as User;
}

beforeEach(() => {
  mockGetFlag.mockReset();
  mockGetPendingInviteToken.mockReset();
  mockClearPendingInviteToken.mockReset();
  mockGetPendingInviteToken.mockReturnValue(null);
});

describe('shouldRedirectToOnboarding', () => {
  it('is false when the profile is already complete, without checking the skip flag', async () => {
    const user = makeUser({
      profile: {
        id: 'p1',
        height_cm: 180,
        weight_kg: 80,
        date_of_birth: '1990-01-01',
        sex: 'MALE',
        fitness_goal: '',
        unit_preference: 'metric',
        bio: '',
      },
    });
    await expect(shouldRedirectToOnboarding(user)).resolves.toBe(false);
    expect(mockGetFlag).not.toHaveBeenCalled();
  });

  it('is true when onboarding is needed and the user has not skipped it', async () => {
    mockGetFlag.mockResolvedValue(false);
    await expect(shouldRedirectToOnboarding(makeUser())).resolves.toBe(true);
  });

  it('is false when onboarding is needed but the user already skipped it', async () => {
    mockGetFlag.mockResolvedValue(true);
    await expect(shouldRedirectToOnboarding(makeUser())).resolves.toBe(false);
  });
});

describe('resolvePostAuthDestination', () => {
  it('resumes a pending gym invite ahead of onboarding, and clears it once consumed', async () => {
    mockGetPendingInviteToken.mockReturnValue('tok123');

    const destination = await resolvePostAuthDestination(makeUser());

    expect(destination).toEqual({ pathname: '/invite/[token]', params: { token: 'tok123' } });
    expect(mockClearPendingInviteToken).toHaveBeenCalledTimes(1);
    // No pending invite means the onboarding check never needs to run.
    expect(mockGetFlag).not.toHaveBeenCalled();
  });

  it('falls back to onboarding vs. tabs when there is no pending invite', async () => {
    mockGetFlag.mockResolvedValue(false);
    await expect(resolvePostAuthDestination(makeUser())).resolves.toBe('/onboarding');

    mockGetFlag.mockResolvedValue(true);
    await expect(resolvePostAuthDestination(makeUser())).resolves.toBe('/(tabs)');
  });
});
