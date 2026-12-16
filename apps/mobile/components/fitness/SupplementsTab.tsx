import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AlertTriangle, Check, Pencil, Pill, Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react-native';
import {
  calculateSupplementStockAndRoi,
  getIstIsoDate,
  type SupplementInventory,
  type SupplementRoiItem,
} from '@habitflow/core';
import { useFitnessStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, ProgressBar, SectionHeader } from '../ui';
import { AddSupplementModal } from './AddSupplementModal';

export function SupplementsTab(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const supplementInventory = useFitnessStore((s) => s.supplementInventory);
  const supplementLogs = useFitnessStore((s) => s.supplementLogs);
  const addSupplement = useFitnessStore((s) => s.addSupplement);
  const updateSupplement = useFitnessStore((s) => s.updateSupplement);
  const deleteSupplement = useFitnessStore((s) => s.deleteSupplement);
  const logSupplementTaken = useFitnessStore((s) => s.logSupplementTaken);
  const deleteSupplementLog = useFitnessStore((s) => s.deleteSupplementLog);

  const [addOpen, setAddOpen] = useState(false);
  const [editingSupp, setEditingSupp] = useState<SupplementInventory | null>(null);
  const todayIso = getIstIsoDate();

  const summary = useMemo(
    () => calculateSupplementStockAndRoi(supplementInventory, supplementLogs, todayIso),
    [supplementInventory, supplementLogs, todayIso]
  );

  const takenTodayMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const log of supplementLogs) {
      if (log.deletedAt || log.date.slice(0, 10) !== todayIso) continue;
      map.set(log.supplementId, (map.get(log.supplementId) ?? 0) + (log.servingsTaken || 1));
    }
    return map;
  }, [supplementLogs, todayIso]);

  const handleLogDose = async (item: SupplementRoiItem) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    const dose = item.supplement.dailyDosage > 0 ? item.supplement.dailyDosage : 1;
    await logSupplementTaken(item.supplement.id, dose, todayIso);
    notifier.success(`Logged ${dose} ${item.supplement.unitLabel} · ${item.supplement.name}`);
  };

  const handleTakeFullStack = async () => {
    const pending = summary.items.filter((i) => (takenTodayMap.get(i.supplement.id) ?? 0) === 0);
    for (const item of pending) {
      const dose = item.supplement.dailyDosage > 0 ? item.supplement.dailyDosage : 1;
      await logSupplementTaken(item.supplement.id, dose, todayIso);
    }
    if (pending.length > 0) {
      notifier.success(`Logged ${pending.length} supplement(s) from your stack`);
    }
  };

  const handleRefill = async (supp: SupplementInventory) => {
    await updateSupplement(supp.id, { remainingServings: supp.totalServings });
    notifier.success(`Refilled ${supp.name} to ${supp.totalServings}`);
  };

  const handleUndoTodayDose = async (supplementId: string) => {
    const todayLog = supplementLogs.find(
      (l) => !l.deletedAt && l.supplementId === supplementId && l.date.slice(0, 10) === todayIso
    );
    if (todayLog) {
      await deleteSupplementLog(todayLog.id);
      notifier.info('Undid dose log');
    }
  };

  const getRoiTone = (status: SupplementRoiItem['roiStatus']) => {
    switch (status) {
      case 'high':
        return { bg: `${tokens.success}22`, fg: tokens.success, label: 'High ROI' };
      case 'moderate':
        return { bg: `${tokens.warning}22`, fg: tokens.warning, label: 'Moderate' };
      case 'wasted':
        return { bg: `${tokens.destructive}22`, fg: tokens.destructive, label: 'Low Use' };
      default:
        return { bg: tokens.muted, fg: tokens.mutedForeground, label: 'Untracked' };
    }
  };

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title="Supplement Stack & ROI"
          subtitle={`Est. ₹${summary.totalMonthlySpendInr.toLocaleString('en-IN')}/mo · ${summary.lowStockItems.length} low stock`}
          action={
            <View style={styles.rightActions}>
              {summary.items.length > 0 ? (
                <Button label="Full Stack" size="sm" variant="secondary" onPress={() => void handleTakeFullStack()} />
              ) : null}
              <Button
                label="Add"
                size="sm"
                variant="primary"
                leftIcon={<Plus size={14} color={tokens.primaryForeground} />}
                onPress={() => {
                  setEditingSupp(null);
                  setAddOpen(true);
                }}
              />
            </View>
          }
        />
      </Card>

      {summary.items.length === 0 ? (
        <Card surface="card" domain="fitness">
          <EmptyState
            domain="fitness"
            icon={<Pill size={26} color={tokens.primary} />}
            title="No active supplements"
            subtitle="Add whey, creatine, or vitamins to track remaining servings and ₹/serving ROI."
            ctaLabel="Add Supplement"
            onCtaPress={() => setAddOpen(true)}
          />
        </Card>
      ) : (
        summary.items.map((item) => {
          const { supplement } = item;
          const total = Math.max(1, supplement.totalServings);
          const stockPct = Math.round((item.derivedRemainingServings / total) * 100);
          const takenToday = takenTodayMap.get(supplement.id) ?? 0;
          const roi = getRoiTone(item.roiStatus);

          return (
            <Card key={supplement.id} surface="card" domain="fitness" style={styles.cardGap}>
              <View style={styles.topRow}>
                <View style={styles.titleCol}>
                  <Text style={[styles.suppName, { color: tokens.foreground }]} numberOfLines={1}>
                    {supplement.name}
                  </Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]} numberOfLines={1}>
                    {supplement.brand ? `${supplement.brand} · ` : ''}
                    {supplement.category.replace('_', ' ')} · ₹{item.costPerServingInr.toFixed(0)}/{supplement.unitLabel}
                    {item.costPer25gProteinInr ? ` · ₹${item.costPer25gProteinInr.toFixed(0)}/25g P` : ''}
                  </Text>
                </View>

                <View style={styles.rightActions}>
                  <View style={[styles.badge, { backgroundColor: roi.bg }]}>
                    <Text style={[styles.badgeText, { color: roi.fg }]}>{roi.label}</Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setEditingSupp(supplement);
                      setAddOpen(true);
                    }}
                    hitSlop={8}
                    accessibilityLabel={`Edit ${supplement.name}`}
                  >
                    <Pencil size={15} color={tokens.primary} />
                  </Pressable>
                  <Pressable
                    onPress={() => void deleteSupplement(supplement.id)}
                    hitSlop={8}
                    accessibilityLabel={`Delete ${supplement.name}`}
                  >
                    <Trash2 size={15} color={tokens.mutedForeground} />
                  </Pressable>
                </View>
              </View>

              <ProgressBar
                progress={stockPct}
                tone={item.isLowStock ? 'destructive' : stockPct < 30 ? 'warning' : 'success'}
                label={`${item.derivedRemainingServings} / ${supplement.totalServings} ${supplement.unitLabel}s left${
                  item.daysRemaining !== null ? ` (~${item.daysRemaining}d)` : ''
                }`}
                showPercentage
              />

              <View style={styles.bottomRow}>
                <View style={styles.metaGroup}>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    30d adherence {item.adherence30dPct}%
                  </Text>
                  {item.isLowStock ? (
                    <View style={styles.lowStockRow}>
                      <AlertTriangle size={12} color={tokens.destructive} />
                      <Text style={[styles.lowStockText, { color: tokens.destructive }]}>Low Stock</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.rightActions}>
                  {item.isLowStock ? (
                    <Button
                      label="Refill"
                      size="sm"
                      variant="secondary"
                      leftIcon={<RefreshCw size={12} color={tokens.primary} />}
                      onPress={() => void handleRefill(supplement)}
                    />
                  ) : null}
                  {takenToday > 0 ? (
                    <Pressable onPress={() => void handleUndoTodayDose(supplement.id)} hitSlop={8}>
                      <RotateCcw size={15} color={tokens.mutedForeground} />
                    </Pressable>
                  ) : null}
                  <Button
                    label={takenToday > 0 ? `Taken (${takenToday})` : 'Log Dose'}
                    size="sm"
                    variant={takenToday > 0 ? 'secondary' : 'primary'}
                    leftIcon={
                      <Check
                        size={14}
                        color={takenToday > 0 ? tokens.success : tokens.primaryForeground}
                      />
                    }
                    onPress={() => void handleLogDose(item)}
                  />
                </View>
              </View>
            </Card>
          );
        })
      )}

      <AddSupplementModal
        visible={addOpen}
        editingSupplement={editingSupp}
        onClose={() => {
          setEditingSupp(null);
          setAddOpen(false);
        }}
        onSubmit={async (data) => {
          if (editingSupp) {
            await updateSupplement(editingSupp.id, data);
            notifier.success(`Updated ${data.name}`);
          } else {
            await addSupplement(data);
            notifier.success(`Added ${data.name}`);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.sm + 2 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: SPACING.sm },
  titleCol: { flex: 1, gap: 2 },
  suppName: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12 },
  rightActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.full },
  badgeText: { fontSize: 11, fontWeight: '700' },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  metaGroup: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, flexWrap: 'wrap', flex: 1 },
  lowStockRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  lowStockText: { fontSize: 11, fontWeight: '700' },
});
