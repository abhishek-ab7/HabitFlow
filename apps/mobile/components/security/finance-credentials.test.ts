import { authenticateAsync } from 'expo-local-authentication';
import { describe, expect, it, vi } from 'vitest';
import { verifyFinanceCredential } from './finance-credentials';

vi.mock('expo-local-authentication', () => ({ authenticateAsync: vi.fn() }));

describe('Finance Vault credentials', () => {
  it('allows verification only after Android reports success', async () => {
    const authenticate = vi.mocked(authenticateAsync);
    authenticate.mockResolvedValueOnce({ success: false, error: 'not_enrolled' });
    authenticate.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    authenticate.mockRejectedValueOnce(new Error('Prompt unavailable'));
    authenticate.mockResolvedValueOnce({ success: true });

    await expect(verifyFinanceCredential('Unlock')).resolves.toMatch(/Set up a screen lock/);
    await expect(verifyFinanceCredential('Unlock')).resolves.toMatch(/cancelled/);
    await expect(verifyFinanceCredential('Unlock')).resolves.toMatch(/could not start/);
    await expect(verifyFinanceCredential('Unlock')).resolves.toBeNull();
    expect(authenticate).toHaveBeenLastCalledWith(expect.objectContaining({ disableDeviceFallback: false }));
  });
});
