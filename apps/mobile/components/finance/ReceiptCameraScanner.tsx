import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Receipt,
} from 'lucide-react-native';
import type { ScannedReceiptDraft } from '@habitflow/ai-contracts';
import { getIstIsoDate } from '@habitflow/core';
import { useFinanceStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, ModalSheet } from '../ui';
import { formatInr } from './finance-format';

const MAX_IMAGE_WIDTH = 1400;
const JPEG_COMPRESS_QUALITY = 0.78;

export interface ReceiptCameraScannerProps {
  visible: boolean;
  onClose: () => void;
}

export function ReceiptCameraScanner({
  visible,
  onClose,
}: ReceiptCameraScannerProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api } = usePlatform();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const createTransaction = useFinanceStore((s) => s.createTransaction);

  const [drafts, setDrafts] = useState<ScannedReceiptDraft[]>([]);
  const [committedIds, setCommittedIds] = useState<Record<string, boolean>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );
  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived && !c.deletedAt),
    [categories]
  );

  const processAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setIsScanning(true);
    setErrorMsg(null);
    try {
      const ctx = ImageManipulator.manipulate(asset.uri);
      if (asset.width && asset.width > MAX_IMAGE_WIDTH) {
        ctx.resize({ width: MAX_IMAGE_WIDTH });
      }
      const imageRef = await ctx.renderAsync();
      const saved = await imageRef.saveAsync({
        format: SaveFormat.JPEG,
        compress: JPEG_COMPRESS_QUALITY,
        base64: true,
      });

      if (!saved.base64) {
        setErrorMsg('Failed to encode receipt image.');
        return;
      }

      const result = await api.scanReceipt({
        images: [
          {
            data: saved.base64,
            mimeType: 'image/jpeg',
            fileName: asset.fileName ?? 'receipt.jpg',
          },
        ],
        categories: activeCategories.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
        recentTransactions: transactions.slice(0, 40).map((t) => ({
          id: t.id,
          title: t.title,
          amount: t.amount,
          date: t.date,
        })),
      });

      setDrafts(result.items ?? []);
      setCommittedIds({});
      if (!result.items || result.items.length === 0) {
        setErrorMsg('No transaction lines could be extracted from this receipt.');
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Receipt scanning failed. Ensure you are online and try again.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleCaptureCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Camera permission is required to scan paper receipts.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (!res.canceled && res.assets[0]) {
      await processAsset(res.assets[0]);
    }
  };

  const handlePickGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (!res.canceled && res.assets[0]) {
      await processAsset(res.assets[0]);
    }
  };

  const commitDraft = async (draft: ScannedReceiptDraft) => {
    if (committedIds[draft.id]) return;

    const matchedCategory =
      activeCategories.find(
        (c) => c.slug.toLowerCase() === draft.categorySlug.toLowerCase()
      ) ?? activeCategories[0];
    const matchedAccount =
      activeAccounts.find((a) => a.type === draft.paymentMethodType) ??
      activeAccounts.find((a) => a.isDefault) ??
      activeAccounts[0];

    await createTransaction({
      title: draft.title || draft.merchantName || 'Scanned Receipt',
      merchantName: draft.merchantName,
      amount: draft.amount,
      type: draft.type,
      categoryId: matchedCategory?.id ?? 'other',
      accountId: matchedAccount?.id ?? 'default',
      date: draft.date || getIstIsoDate(),
      notes: draft.notes ?? (draft.referenceId ? `Ref: ${draft.referenceId}` : undefined),
    });

    setCommittedIds((prev) => ({ ...prev, [draft.id]: true }));
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  const pendingDrafts = drafts.filter((d) => !committedIds[d.id]);

  const handleCommitAll = async () => {
    for (const draft of pendingDrafts) {
      await commitDraft(draft);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Scan Receipt"
      subtitle="Camera or UPI screenshot → AI extraction with 24h duplicate guard"
      footer={
        pendingDrafts.length > 1 ? (
          <Button
            label={`Commit All (${pendingDrafts.length})`}
            onPress={() => void handleCommitAll()}
            fullWidth
          />
        ) : undefined
      }
    >
      <View style={styles.captureRow}>
        <View style={styles.flex}>
          <Button
            label="Take Photo"
            onPress={() => void handleCaptureCamera()}
            disabled={isScanning}
            leftIcon={<Camera size={16} color={tokens.primaryForeground} />}
            fullWidth
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="From Gallery"
            variant="secondary"
            onPress={() => void handlePickGallery()}
            disabled={isScanning}
            leftIcon={<ImageIcon size={16} color={tokens.foreground} />}
            fullWidth
          />
        </View>
      </View>

      {isScanning ? (
        <View style={[styles.loadingBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
          <ActivityIndicator size="small" color={tokens.primary} />
          <Text style={[styles.loadingText, { color: tokens.mutedForeground }]}>
            Optimizing image (1400px JPEG) &amp; extracting receipt...
          </Text>
        </View>
      ) : null}

      {errorMsg ? (
        <View style={[styles.errorBox, { borderColor: tokens.destructive }]}>
          <Text style={[styles.errorText, { color: tokens.destructive }]}>{errorMsg}</Text>
        </View>
      ) : null}

      {!isScanning && drafts.length === 0 ? (
        <EmptyState
          icon={<Receipt size={26} color={tokens.primary} />}
          title="Ready to scan"
          subtitle="Snap a restaurant bill, fuel slip, or UPI payment screenshot for instant extraction."
        />
      ) : null}

      {drafts.map((draft) => {
        const isCommitted = Boolean(committedIds[draft.id]);
        return (
          <Card key={draft.id} style={styles.draftCard}>
            <View style={styles.draftTop}>
              <View style={styles.draftInfo}>
                <Text style={[styles.draftTitle, { color: tokens.foreground }]}>
                  {draft.title || draft.merchantName}
                </Text>
                <Text style={[styles.draftMeta, { color: tokens.mutedForeground }]}>
                  {draft.date} · {draft.categorySlug} · {draft.paymentMethodType.toUpperCase()} ·{' '}
                  {Math.round(draft.confidence * 100)}%
                </Text>
              </View>
              <Text style={[styles.draftAmount, { color: tokens.foreground }]}>
                {formatInr(draft.amount)}
              </Text>
            </View>

            {draft.duplicateWarning ? (
              <View
                style={[
                  styles.dupBadge,
                  { backgroundColor: 'rgba(245,158,11,0.12)', borderColor: tokens.warning },
                ]}
              >
                <AlertTriangle size={14} color={tokens.warning} />
                <Text style={[styles.dupText, { color: tokens.warning }]}>
                  Possible 24h duplicate: {draft.duplicateWarning.existingTitle} (
                  {formatInr(draft.duplicateWarning.amount)} on {draft.duplicateWarning.date})
                </Text>
              </View>
            ) : null}

            {isCommitted ? (
              <View style={styles.committedRow}>
                <CheckCircle2 size={15} color={tokens.success} />
                <Text style={[styles.committedText, { color: tokens.success }]}>
                  Added to Finance Ledger
                </Text>
              </View>
            ) : (
              <Button
                label="Commit to Ledger"
                size="sm"
                variant={draft.duplicateWarning ? 'secondary' : 'primary'}
                leftIcon={
                  <Check
                    size={14}
                    color={draft.duplicateWarning ? tokens.foreground : tokens.primaryForeground}
                  />
                }
                onPress={() => void commitDraft(draft)}
              />
            )}
          </Card>
        );
      })}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  captureRow: { flexDirection: 'row', gap: SPACING.sm },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  loadingText: { fontSize: 13, flex: 1 },
  errorBox: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    backgroundColor: 'rgba(239,68,68,0.08)',
  },
  errorText: { fontSize: 13, fontWeight: '600' },
  draftCard: { gap: SPACING.sm },
  draftTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  draftInfo: { flex: 1, gap: 2 },
  draftTitle: { fontSize: 15, fontWeight: '700' },
  draftMeta: { fontSize: 12 },
  draftAmount: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dupBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
  },
  dupText: { fontSize: 12, fontWeight: '600', flex: 1 },
  committedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  committedText: { fontSize: 13, fontWeight: '700' },
});
