import { describe, expect, it } from 'vitest';
import {
  MOBILE_AVATARS,
  normalizeUsername,
  resolveAvatarPreset,
  resolveProfileDisplayName,
  validateEmailAddress,
  validatePasswordChange,
} from '../account-profile-helpers';

describe('account profile helpers', () => {
  it('prefers saved userName over email prefix in dashboard display name', () => {
    expect(
      resolveProfileDisplayName({
        settingsUserName: '  Abhishek Saini  ',
        userEmail: 'abhishek143saini@gmail.com',
        isOfflineDemo: false,
      })
    ).toBe('Abhishek Saini');

    expect(
      resolveProfileDisplayName({
        settingsUserName: '   ',
        userEmail: 'abhishek143saini@gmail.com',
        isOfflineDemo: false,
      })
    ).toBe('abhishek143saini');

    expect(
      resolveProfileDisplayName({
        settingsUserName: null,
        userEmail: null,
        isOfflineDemo: true,
      })
    ).toBe('Demo Explorer');
  });

  it('normalizes usernames and validates email and passwords', () => {
    expect(normalizeUsername(' @Abhi_Saini! ')).toBe('abhi_saini');
    expect(validateEmailAddress('not-an-email')).toBe('Enter a valid email address');
    expect(validateEmailAddress('user@example.com')).toBeNull();
    expect(validatePasswordChange('12345', '12345')).toBe('Password must be at least 6 characters');
    expect(validatePasswordChange('secret12', 'secret99')).toBe('Passwords do not match');
    expect(validatePasswordChange('secret12', 'secret12')).toBeNull();
  });

  it('resolves avatar presets safely', () => {
    expect(resolveAvatarPreset('avatar-4').id).toBe('avatar-4');
    expect(resolveAvatarPreset('unknown').id).toBe(MOBILE_AVATARS[0].id);
  });
});
