import { needsOnboarding, onboardingSkipKey } from '../onboarding';
import type { UserProfile } from '../../types';

describe('needsOnboarding', () => {
  it('is true when the profile is missing entirely', () => {
    expect(needsOnboarding(null)).toBe(true);
    expect(needsOnboarding(undefined)).toBe(true);
  });

  it('is true when any required field is missing', () => {
    const base: UserProfile = {
      id: 'p1',
      height_cm: 180,
      weight_kg: 80,
      date_of_birth: '1990-01-01',
      sex: 'MALE',
      fitness_goal: '',
      unit_preference: 'metric',
      bio: '',
    };

    expect(needsOnboarding({ ...base, height_cm: undefined })).toBe(true);
    expect(needsOnboarding({ ...base, weight_kg: undefined })).toBe(true);
    expect(needsOnboarding({ ...base, date_of_birth: undefined })).toBe(true);
    expect(needsOnboarding({ ...base, sex: undefined })).toBe(true);
  });

  it('is false once every required field is filled in', () => {
    expect(
      needsOnboarding({
        id: 'p1',
        height_cm: 180,
        weight_kg: 80,
        date_of_birth: '1990-01-01',
        sex: 'MALE',
        fitness_goal: '',
        unit_preference: 'metric',
        bio: '',
      })
    ).toBe(false);
  });
});

describe('onboardingSkipKey', () => {
  it('scopes the skip flag to a specific user id', () => {
    expect(onboardingSkipKey('abc')).toBe('fitlog_onboarding_skipped_abc');
    expect(onboardingSkipKey(42)).toBe('fitlog_onboarding_skipped_42');
    expect(onboardingSkipKey('abc')).not.toBe(onboardingSkipKey('def'));
  });
});
