import type { Href } from 'expo-router';
import type { User } from '../types';
import { getFlag } from './secureStore';
import { needsOnboarding, onboardingSkipKey } from './onboarding';
import { getPendingInviteToken, clearPendingInviteToken } from './pendingInvite';

/**
 * Single source of truth for "does `user` still need the onboarding flow right now".
 * Previously this check (needsOnboarding + the per-user skip flag) was reimplemented
 * independently in app/index.tsx, app/(tabs)/_layout.tsx, and app/(auth)/login.tsx —
 * any future change to the rule had to be made in three places.
 */
export async function shouldRedirectToOnboarding(user: User): Promise<boolean> {
  if (!needsOnboarding(user.profile)) return false;
  const skipped = await getFlag(onboardingSkipKey(user.id));
  return !skipped;
}

/**
 * Decides where `user` should land right after becoming authenticated — on login,
 * on signup, or on app launch with a restored session.
 *
 * Resumes a pending gym-invite deep link first: `/invite/[token]` stashes its token
 * here (see pendingInvite.ts) when an unauthenticated visitor gets bounced to
 * `/(auth)/login`, so the invite isn't silently lost the moment they authenticate.
 * Otherwise falls back to onboarding vs. the main tabs.
 */
export async function resolvePostAuthDestination(user: User): Promise<Href> {
  const pendingInviteToken = getPendingInviteToken();
  if (pendingInviteToken) {
    clearPendingInviteToken();
    return { pathname: '/invite/[token]', params: { token: pendingInviteToken } };
  }
  return (await shouldRedirectToOnboarding(user)) ? '/onboarding' : '/(tabs)';
}
