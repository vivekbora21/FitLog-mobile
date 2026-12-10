import { kv } from './kv';

const PENDING_INVITE_KEY = 'fitlog_pending_invite_token';

/**
 * A gym invite link (`/invite/[token]`) opened by someone who isn't signed in used to
 * be a dead end: the screen bounced straight to `/(auth)/login` with no way to resume
 * the invite afterwards, so post-auth navigation always landed on onboarding/tabs and
 * the invite was silently lost. This persists the token across that login/signup
 * detour so whichever post-auth navigation decision runs next (see
 * `resolvePostAuthDestination` in `./authNav`) can send the user back to accept it.
 */
export function setPendingInviteToken(token: string): void {
  kv.set(PENDING_INVITE_KEY, token);
}

export function getPendingInviteToken(): string | null {
  return kv.get(PENDING_INVITE_KEY);
}

export function clearPendingInviteToken(): void {
  kv.remove(PENDING_INVITE_KEY);
}
