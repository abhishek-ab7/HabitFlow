import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Eye, EyeOff, Lock } from 'lucide-react-native';
import { usePlatform } from '@habitflow/controllers';
import { updatePasswordAndroid } from '../../adapters/supabase-client';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, ModalSheet } from '../ui';
import { validatePasswordChange } from './account-profile-helpers';

export interface ChangePasswordModalProps {
  visible: boolean;
  isOfflineDemo: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({
  visible,
  isOfflineDemo,
  onClose,
}: ChangePasswordModalProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    if (saving) return;
    setError(null);
    setNewPassword('');
    setConfirmPassword('');
    onClose();
  };

  const handleSubmit = async () => {
    setError(null);
    if (isOfflineDemo) {
      setError('Sign in with an online account to change your password.');
      return;
    }

    const validationError = validatePasswordChange(newPassword, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      await updatePasswordAndroid(newPassword);
      notifier.success('Password updated successfully');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update password';
      setError(msg);
      notifier.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={handleClose}
      title="Change Password"
      subtitle="Update the password linked to your HabitFlow account."
      footer={
        <View style={styles.footerRow}>
          <View style={styles.footerBtn}>
            <Button label="Cancel" variant="secondary" onPress={handleClose} disabled={saving} />
          </View>
          <View style={styles.footerBtn}>
            <Button
              label={saving ? 'Updating...' : 'Update Password'}
              onPress={() => void handleSubmit()}
              loading={saving}
              disabled={saving || isOfflineDemo}
            />
          </View>
        </View>
      }
    >
      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: tokens.foreground }]}>New Password</Text>
        <View style={[styles.inputWrap, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
          <Lock size={16} color={tokens.mutedForeground} />
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry={!showPasswords}
            placeholder="Minimum 6 characters"
            placeholderTextColor={tokens.mutedForeground}
            autoCapitalize="none"
            editable={!saving && !isOfflineDemo}
            style={[styles.input, { color: tokens.foreground }]}
          />
          <Pressable
            onPress={() => setShowPasswords((v) => !v)}
            accessibilityLabel={showPasswords ? 'Hide passwords' : 'Show passwords'}
            hitSlop={8}
          >
            {showPasswords ? (
              <EyeOff size={16} color={tokens.mutedForeground} />
            ) : (
              <Eye size={16} color={tokens.mutedForeground} />
            )}
          </Pressable>
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: tokens.foreground }]}>Confirm Password</Text>
        <View style={[styles.inputWrap, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
          <Lock size={16} color={tokens.mutedForeground} />
          <TextInput
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showPasswords}
            placeholder="Re-enter new password"
            placeholderTextColor={tokens.mutedForeground}
            autoCapitalize="none"
            editable={!saving && !isOfflineDemo}
            style={[styles.input, { color: tokens.foreground }]}
          />
        </View>
      </View>

      {error ? (
        <Text style={[styles.errorText, { color: tokens.destructive }]}>{error}</Text>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { gap: 6, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: { flex: 1, fontSize: 14, paddingVertical: 0 },
  errorText: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  footerRow: { flexDirection: 'row', gap: 10 },
  footerBtn: { flex: 1 },
});
