import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertTriangle, CalendarCheck2, Sparkles, TrendingUp } from 'lucide-react-native';
import type { LifeOsAnalyticsSnapshot } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, ProgressBar, SectionHeader } from '../ui';
import { formatInr } from '../finance/finance-format';

export interface PulseTabProps {
  snapshot: LifeOsAnalyticsSnapshot;
}

export function PulseTab({ snapshot }: PulseTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const router = useRouter();
  const { habits, finance, fitness, intelligence, weights } = snapshot;
  const delta = Math.round(snapshot.lifeOsScoreDelta);
  const corr = intelligence.habitSpendCorrelation;

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="analytics" style={styles.cardGap}>
        <View style={styles.heroTop}>
          <View style={styles.rowCenter}>
            <Sparkles size={18} color={tokens.primary} />
            <Text style={[styles.heroLabel, { color: tokens.mutedForeground }]}>
              Unified Life OS Score
            </Text>
          </View>
          <View
            style={[
              styles.deltaPill,
              {
                backgroundColor: delta >= 0 ? tokens.success : tokens.destructive,
              },
            ]}
          >
            <Text style={styles.deltaText}>
              {delta >= 0 ? `+${delta}` : String(delta)} pts
            </Text>
          </View>
        </View>

        <View style={styles.scoreRow}>
          <Text style={[styles.scoreVal, { color: tokens.primary }]}>
            {Math.round(snapshot.lifeOsScore)}
          </Text>
          <Text style={[styles.scoreMax, { color: tokens.mutedForeground }]}>/ 100</Text>
        </View>

        <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
          {snapshot.window.dateSpanLabel} · Weighted across active domains
        </Text>

        <View style={styles.barsWrap}>
          <ProgressBar
            label={`Habits (${weights.habitsPct}% weight)`}
            progress={habits.score}
            tone="success"
            showPercentage
          />
          {finance.enabled ? (
            <ProgressBar
              label={`Finance (${weights.financePct}% weight)`}
              progress={finance.score}
              tone="info"
              showPercentage
            />
          ) : null}
          {fitness.enabled ? (
            <ProgressBar
              label={`Fitness (${weights.fitnessPct}% weight)`}
              progress={fitness.score}
              tone="warning"
              showPercentage
            />
          ) : null}
        </View>
      </Card>

      <Card surface="card" domain="ai" style={styles.cardGap}>
        <View style={styles.resetHeader}>
          <View style={[styles.resetIcon, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }]}>
            <CalendarCheck2 size={20} color={tokens.primary} />
          </View>
          <View style={styles.flexOne}>
            <Text style={[styles.resetTitle, { color: tokens.foreground }]}>
              Sunday Weekly Reset
            </Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Review 7-day truths, AI root-cause diagnosis & next-week adjustments.
            </Text>
          </View>
        </View>
        <Button
          label="Open Weekly Review"
          onPress={() => router.push('/weekly-review')}
          fullWidth
          size="md"
        />
      </Card>

      <Card surface="card" domain="analytics" style={styles.cardGap}>
        <SectionHeader
          title="Habit–Spend Correlation"
          subtitle="Daily spend on high-consistency vs low-consistency habit days"
        />
        {corr.hasEnoughData ? (
          <View style={styles.corrGrid}>
            <View style={[styles.corrBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
              <Text style={[styles.corrLabel, { color: tokens.mutedForeground }]}>
                High Habit Days ({corr.highHabitDaysCount}d)
              </Text>
              <Text style={[styles.corrVal, { color: tokens.success }]}>
                {formatInr(corr.highHabitAvgSpendInr)}/d
              </Text>
            </View>
            <View style={[styles.corrBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
              <Text style={[styles.corrLabel, { color: tokens.mutedForeground }]}>
                Low Habit Days ({corr.lowHabitDaysCount}d)
              </Text>
              <Text style={[styles.corrVal, { color: tokens.warning }]}>
                {formatInr(corr.lowHabitAvgSpendInr)}/d
              </Text>
            </View>
          </View>
        ) : (
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Log habits and daily expenses for a few more days to unlock your personal spend correlation.
          </Text>
        )}
        {corr.hasEnoughData && corr.dailySavingsDeltaInr > 0 ? (
          <View style={styles.rowCenter}>
            <TrendingUp size={14} color={tokens.success} />
            <Text style={[styles.meta, { color: tokens.success }]}>
              High-discipline days save ~{formatInr(corr.dailySavingsDeltaInr)} per day on average.
            </Text>
          </View>
        ) : null}
      </Card>

      <Card surface="card" domain="analytics" style={styles.cardGap}>
        <SectionHeader
          title={`Cross-Domain Signals (${intelligence.alerts.length + finance.anomalies.length})`}
          subtitle="Correlations, triggers & spending anomalies"
        />
        {intelligence.alerts.length === 0 && finance.anomalies.length === 0 ? (
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            All systems balanced. Keep logging habits, meals, and spend to surface cross-domain alerts.
          </Text>
        ) : (
          <View style={styles.alertList}>
            {intelligence.alerts.slice(0, 5).map((alert) => (
              <View key={alert.id} style={[styles.alertRow, { borderTopColor: tokens.border }]}>
                <View style={styles.rowCenter}>
                  <AlertTriangle
                    size={14}
                    color={alert.severity === 'critical' ? tokens.destructive : tokens.warning}
                  />
                  <Text style={[styles.alertTitle, { color: tokens.foreground }]}>
                    {alert.title}
                  </Text>
                </View>
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                  {alert.description}
                </Text>
              </View>
            ))}
            {finance.anomalies.slice(0, 3).map((anom) => (
              <View key={anom.id} style={[styles.alertRow, { borderTopColor: tokens.border }]}>
                <View style={styles.rowCenter}>
                  <AlertTriangle size={14} color={tokens.destructive} />
                  <Text style={[styles.alertTitle, { color: tokens.foreground }]}>
                    {anom.title}
                  </Text>
                </View>
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                  {anom.description}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroLabel: { fontSize: 13, fontWeight: '700' },
  deltaPill: { borderRadius: RADII.full, paddingHorizontal: 10, paddingVertical: 3 },
  deltaText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  scoreVal: { fontSize: 40, fontWeight: '900', letterSpacing: -1 },
  scoreMax: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 12, lineHeight: 17 },
  barsWrap: { gap: 10, paddingTop: 4 },
  resetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resetIcon: {
    width: 42,
    height: 42,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: { flex: 1, gap: 2 },
  resetTitle: { fontSize: 15, fontWeight: '800' },
  corrGrid: { flexDirection: 'row', gap: 10 },
  corrBox: { flex: 1, borderWidth: 1, borderRadius: RADII.lg, padding: 10, gap: 4 },
  corrLabel: { fontSize: 11, fontWeight: '600' },
  corrVal: { fontSize: 17, fontWeight: '800' },
  alertList: { gap: 10 },
  alertRow: { borderTopWidth: 1, paddingTop: 10, gap: 4 },
  alertTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
});
