import { authenticateAsync } from 'expo-local-authentication';

export async function verifyFinanceCredential(promptMessage: string): Promise<string | null> {
  try {
    const result = await authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      biometricsSecurityLevel: 'strong',
      disableDeviceFallback: false,
    });

    if (result.success === true) return null;
    if (result.error === 'not_enrolled' || result.error === 'passcode_not_set') {
      return 'Set up a screen lock in Android Settings, then try again.';
    }
    if (result.error === 'user_cancel' || result.error === 'system_cancel' || result.error === 'app_cancel') {
      return 'Verification was cancelled. Try again when you’re ready.';
    }
  } catch {
    return 'Android could not start verification. Try again.';
  }
  return 'Verification failed. Try your Android screen lock again.';
}
