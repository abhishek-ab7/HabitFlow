import React, { useEffect, useState } from 'react';
import { View, Text, Switch, PermissionsAndroid } from 'react-native';
import { usePlatform } from '@habitflow/controllers';
import { Card, SectionHeader, Button } from '../ui';
import { useAppTheme } from '../../theme/ThemeProvider';
import { configureCapture, getCaptureSettings, runCapture, type CaptureSettings } from '../../services/life-automation';
import { requestHealthConnectPermissions, requestBackgroundHealthPermission } from '../../services/health-connect';
import { isNotificationListenerEnabled, openNotificationListenerSettings } from '../../native-modules/android-sms-capture';

export function CaptureSettingsCard({ owner, unlocked }: { owner: string; unlocked: boolean }) {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();
  const [settings, setSettings] = useState<CaptureSettings>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { void getCaptureSettings(owner).then(setSettings); }, [owner]);
  if (!settings || settings.owner !== owner) return null;

  async function save(next: CaptureSettings) {
    setBusy(true);
    try {
      if (next.health && !settings?.health) {
        if (!(await requestHealthConnectPermissions()).granted) {
          notifier.info('Allow Health Connect access to start syncing.');
          return;
        }
        if (!await requestBackgroundHealthPermission().catch(() => false)) {
          notifier.info('Health data will refresh when you open HabitFlow.');
        }
      }
      if (next.paymentsSince && !settings?.paymentsSince) {
        const sms = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
        if (sms !== PermissionsAndroid.RESULTS.GRANTED) notifier.info('SMS access off. Only permitted payment notifications will be captured.');
      }
      const registered = await configureCapture(next);
      setSettings(next);
      if (!registered) notifier.info('Background work unavailable. Capture will run when you open HabitFlow.');
      if (next.paymentsSince && !settings?.paymentsSince && !isNotificationListenerEnabled()) {
        openNotificationListenerSettings();
      }
      await runCapture();
    } catch {
      notifier.error('Capture incomplete. Check permissions and retry.');
    } finally { setBusy(false); }
  }

  return <Card surface="card" style={{ gap: 12 }}>
    <SectionHeader title="Automatic capture" subtitle="Refresh on open and when Android allows background work." />
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ color: tokens.foreground, flex: 1 }}>Sync Health Connect both ways</Text>
      <Switch accessibilityLabel="Automatic Health Connect sync" disabled={busy} value={settings.health}
        onValueChange={health => void save({ ...settings, health })} />
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ color: tokens.foreground, flex: 1 }}>New bank SMS and payment alerts</Text>
      <Switch accessibilityLabel="Automatic expense capture" disabled={!unlocked || busy} value={!!settings.paymentsSince}
        onValueChange={enabled => void save({ ...settings, paymentsSince: enabled ? Date.now() : 0 })} />
    </View>
    <Text style={{ color: tokens.mutedForeground }}>{unlocked
      ? 'Uses approved merchant rules. Review unmatched alerts in Daily Brief. Only the pending count syncs before approval.'
      : 'Unlock Finance to change payment capture.'}</Text>
    <Button label="Refresh now" size="sm" variant="secondary" disabled={busy} onPress={() => void save(settings)} />
  </Card>;
}
