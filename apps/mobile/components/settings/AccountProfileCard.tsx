import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, KeyRound, Mail, Save, User } from 'lucide-react-native';
import { usePlatform, useUserSettingsStore } from '@habitflow/controllers';
import { getMobileSupabaseClient } from '../../adapters/supabase-client';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import {
  MOBILE_AVATARS,
  normalizeUsername,
  resolveAvatarPreset,
  resolveProfileDisplayName,
  validateEmailAddress,
} from './account-profile-helpers';

export interface AccountProfileCardProps {
  onOpenChangePassword: () => void;
}

export function AccountProfileCard({
  onOpenChangePassword,
}: AccountProfileCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { userEmail, isOfflineDemo } = useMobileApp();
  const { notifier, sensory } = usePlatform();
  const settings = useUserSettingsStore((s) => s.settings);
  const updateSettings = useUserSettingsStore((s) => s.updateSettings);

  const [displayName, setDisplayName] = useState(settings?.userName ?? '');
  const [username, setUsername] = useState('');
  const [avatarId, setAvatarId] = useState(settings?.avatarId ?? MOBILE_AVATARS[0].id);
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState(userEmail ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);

  useEffect(() => {
    if (settings?.userName !== undefined) {
      setDisplayName(settings.userName ?? '');
    }
    if (settings?.avatarId) {
      setAvatarId(settings.avatarId);
    }
  }, [settings?.userName, settings?.avatarId]);

  useEffect(() => {
    setEmailInput(userEmail ?? '');
  }, [userEmail]);

  useEffect(() => {
    if (isOfflineDemo) return;
    let active = true;
    void getMobileSupabaseClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!active || !data.user) return;
        const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
        const metaUsername = typeof meta.username === 'string' ? meta.username : '';
        const metaFullName = typeof meta.full_name === 'string' ? meta.full_name : '';
        if (metaUsername) setUsername(metaUsername);
        if (!settings?.userName && metaFullName) setDisplayName(metaFullName);
      })
      .catch(() => {
        // Offline or auth metadata unavailable
      });
    return () => {
      active = false;
    };
  }, [isOfflineDemo, settings?.userName]);

  const activeAvatar = resolveAvatarPreset(avatarId);
  const previewName = resolveProfileDisplayName({
    settingsUserName: displayName,
    userEmail,
    isOfflineDemo,
  });

  const handleSaveProfile = async () => {
    const trimmedName = displayName.trim();
    const cleanUsername = normalizeUsername(username);
    setSavingProfile(true);
    try {
      await updateSettings({
        userName: trimmedName || undefined,
        avatarId,
      });

      if (!isOfflineDemo) {
        const { error } = await getMobileSupabaseClient().auth.updateUser({
          data: {
            full_name: trimmedName || undefined,
            username: cleanUsername || undefined,
            avatar_id: avatarId,
          },
        });
        if (error) {
          throw error;
        }
      }

      setUsername(cleanUsername);
      sensory.trigger('success');
      notifier.success('Profile saved');
    } catch (err) {
      notifier.error(err instanceof Error ? err.message : 'Profile saved locally; cloud sync pending');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateEmail = async () => {
    const errMsg = validateEmailAddress(emailInput);
    if (errMsg) {
      notifier.error(errMsg);
      return;
    }

    const nextEmail = emailInput.trim();
    if (nextEmail === userEmail) {
      setEditingEmail(false);
      return;
    }

    setSavingEmail(true);
    try {
      const { error } = await getMobileSupabaseClient().auth.updateUser({ email: nextEmail });
      if (error) throw error;
      sensory.trigger('success');
      notifier.success('Confirmation link sent to your email address');
      setEditingEmail(false);
    } catch (err) {
      notifier.error(err instanceof Error ? err.message : 'Could not update email');
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
      <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Profile &amp; Account</Text>

      <View style={styles.identityRow}>
        <View style={[styles.avatarPreview, { backgroundColor: activeAvatar.accentHex }]}>
          <Text style={styles.avatarEmoji}>{activeAvatar.emoji}</Text>
        </View>
        <View style={styles.identityMeta}>
          <Text style={[styles.previewName, { color: tokens.foreground }]}>{previewName}</Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            {username ? `@${normalizeUsername(username)} · ` : ''}
            {isOfflineDemo ? 'Offline Demo' : userEmail ?? 'HabitFlow User'}
          </Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatarRow}>
        {MOBILE_AVATARS.map((item) => {
          const selected = item.id === avatarId;
          return (
            <Pressable
              key={item.id}
              onPress={() => setAvatarId(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`Select ${item.label} avatar`}
              style={[
                styles.avatarChip,
                {
                  backgroundColor: `${item.accentHex}22`,
                  borderColor: selected ? tokens.primary : tokens.border,
                },
              ]}
            >
              <Text style={styles.avatarChipEmoji}>{item.emoji}</Text>
              {selected ? (
                <View style={[styles.avatarCheck, { backgroundColor: tokens.primary }]}>
                  <Check size={9} color="#ffffff" strokeWidth={3} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Display Name</Text>
        <View style={[styles.inputBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
          <User size={15} color={tokens.mutedForeground} />
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Your name"
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.input, { color: tokens.foreground }]}
          />
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Username</Text>
        <View style={[styles.inputBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
          <Text style={[styles.atPrefix, { color: tokens.mutedForeground }]}>@</Text>
          <TextInput
            value={username}
            onChangeText={setUsername}
            placeholder="username"
            placeholderTextColor={tokens.mutedForeground}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { color: tokens.foreground }]}
          />
        </View>
      </View>

      {!isOfflineDemo ? (
        <View style={styles.fieldGroup}>
          <View style={styles.emailHeader}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Account Email</Text>
            <Pressable onPress={() => setEditingEmail((v) => !v)} hitSlop={8}>
              <Text style={[styles.linkText, { color: tokens.primary }]}>
                {editingEmail ? 'Cancel' : 'Change Email'}
              </Text>
            </Pressable>
          </View>
          {editingEmail ? (
            <View style={styles.emailEditRow}>
              <View style={[styles.inputBox, styles.emailInputWrap, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
                <Mail size={15} color={tokens.mutedForeground} />
                <TextInput
                  value={emailInput}
                  onChangeText={setEmailInput}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="new@email.com"
                  placeholderTextColor={tokens.mutedForeground}
                  style={[styles.input, { color: tokens.foreground }]}
                />
              </View>
              <Pressable
                onPress={() => void handleUpdateEmail()}
                disabled={savingEmail}
                style={[styles.smallBtn, { backgroundColor: tokens.primary, opacity: savingEmail ? 0.6 : 1 }]}
              >
                <Text style={styles.smallBtnText}>{savingEmail ? '...' : 'Verify'}</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={[styles.emailValue, { color: tokens.foreground }]}>
              {userEmail ?? 'No email linked'}
            </Text>
          )}
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => void handleSaveProfile()}
          disabled={savingProfile}
          style={[
            styles.actionBtn,
            styles.saveBtn,
            { backgroundColor: tokens.primary, borderColor: tokens.primary, opacity: savingProfile ? 0.65 : 1 },
          ]}
        >
          <Save size={15} color={tokens.primaryForeground} />
          <Text style={[styles.actionBtnText, { color: tokens.primaryForeground }]}>
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </Text>
        </Pressable>

        <Pressable
          onPress={onOpenChangePassword}
          disabled={isOfflineDemo}
          style={[
            styles.actionBtn,
            { backgroundColor: tokens.background, borderColor: tokens.border, opacity: isOfflineDemo ? 0.5 : 1 },
          ]}
        >
          <KeyRound size={15} color={tokens.primary} />
          <Text style={[styles.actionBtnText, { color: tokens.foreground }]}>Password</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarPreview: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  avatarEmoji: { fontSize: 22 },
  identityMeta: { flex: 1, gap: 2 },
  previewName: { fontSize: 15, fontWeight: '800' },
  meta: { fontSize: 12 },
  avatarRow: { gap: 8, paddingVertical: 2 },
  avatarChip: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  avatarChipEmoji: { fontSize: 19 },
  avatarCheck: { position: 'absolute', bottom: -2, right: -2, width: 15, height: 15, borderRadius: 7.5, alignItems: 'center', justifyContent: 'center' },
  fieldGroup: { gap: 5 },
  label: { fontSize: 12, fontWeight: '700' },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 9 },
  atPrefix: { fontSize: 14, fontWeight: '700' },
  input: { flex: 1, fontSize: 14, paddingVertical: 0 },
  emailHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  linkText: { fontSize: 12, fontWeight: '700' },
  emailValue: { fontSize: 13, fontWeight: '600' },
  emailEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emailInputWrap: { flex: 1 },
  smallBtn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  smallBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14 },
  saveBtn: { flex: 1 },
  actionBtnText: { fontSize: 13, fontWeight: '700' },
});
