export interface MobileAvatarPreset {
  id: string;
  label: string;
  emoji: string;
  accentHex: string;
}

export const MOBILE_AVATARS: readonly MobileAvatarPreset[] = [
  { id: 'avatar-1', label: 'Visionary', emoji: '🚀', accentHex: '#3b82f6' },
  { id: 'avatar-2', label: 'Strategist', emoji: '🧭', accentHex: '#a855f7' },
  { id: 'avatar-3', label: 'Builder', emoji: '🛠️', accentHex: '#f97316' },
  { id: 'avatar-4', label: 'Explorer', emoji: '🌿', accentHex: '#10b981' },
  { id: 'avatar-5', label: 'Creator', emoji: '✨', accentHex: '#ec4899' },
  { id: 'avatar-6', label: 'Achiever', emoji: '🏆', accentHex: '#6366f1' },
  { id: 'avatar-7', label: 'Guardian', emoji: '🛡️', accentHex: '#14b8a6' },
  { id: 'avatar-8', label: 'Mastermind', emoji: '🧠', accentHex: '#ef4444' },
];

export function resolveAvatarPreset(avatarId?: string | null): MobileAvatarPreset {
  return MOBILE_AVATARS.find((item) => item.id === avatarId) ?? MOBILE_AVATARS[0];
}

export function resolveProfileDisplayName(input: {
  settingsUserName?: string | null;
  userEmail?: string | null;
  isOfflineDemo?: boolean;
}): string {
  const custom = input.settingsUserName?.trim();
  if (custom) return custom;
  if (input.userEmail && input.userEmail.includes('@')) {
    return input.userEmail.split('@')[0] || 'Friend';
  }
  return input.isOfflineDemo ? 'Demo Explorer' : 'Friend';
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .toLowerCase();
}

export function validateEmailAddress(raw: string): string | null {
  const email = raw.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address';
  }
  return null;
}

export function validatePasswordChange(
  newPassword: string,
  confirmPassword: string
): string | null {
  if (newPassword.length < 6) {
    return 'Password must be at least 6 characters';
  }
  if (newPassword !== confirmPassword) {
    return 'Passwords do not match';
  }
  return null;
}
