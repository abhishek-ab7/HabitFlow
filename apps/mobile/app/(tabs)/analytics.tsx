import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Activity, BarChart3, Sparkles } from 'lucide-react-native';
import { useLifeOsAnalytics } from '@habitflow/controllers';
import { useAppTheme } from '../../theme/ThemeProvider';

export default function AnalyticsTabScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const snapshot = useLifeOsAnalytics('30d');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: tokens.foreground }]}>Life OS Analytics</Text>
        <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
          30-day unified score across Habits, Finance & Fitness
        </Text>

        <View style={[styles.heroCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <View style={styles.rowHeader}>
            <Sparkles size={18} color={tokens.primary} />
            <Text style={[styles.cardTitle, { color: tokens.foreground }]}>Unified Life OS Score</Text>
          </View>
          <Text style={[styles.scoreVal, { color: tokens.primary }]}>
            {Math.round(snapshot.lifeOsScore)} / 100
          </Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            Delta vs previous period: {snapshot.lifeOsScoreDelta >= 0 ? '+' : ''}
            {Math.round(snapshot.lifeOsScoreDelta)} pts
          </Text>
        </View>

        <View style={styles.grid}>
          <View style={[styles.pillarCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <BarChart3 size={16} color={tokens.success} />
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>Habits</Text>
            <Text style={[styles.pillarVal, { color: tokens.foreground }]}>
              {Math.round(snapshot.habits.score)}
            </Text>
          </View>
          <View style={[styles.pillarCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <Activity size={16} color={tokens.warning} />
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>Fitness</Text>
            <Text style={[styles.pillarVal, { color: tokens.foreground }]}>
              {Math.round(snapshot.fitness.score)}
            </Text>
          </View>
          <View style={[styles.pillarCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <BarChart3 size={16} color={tokens.info} />
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>Finance</Text>
            <Text style={[styles.pillarVal, { color: tokens.foreground }]}>
              {Math.round(snapshot.finance.score)}
            </Text>
          </View>
        </View>

        <View style={[styles.heroCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.cardTitle, { color: tokens.foreground }]}>
            Cross-Domain Signals ({snapshot.intelligence.alerts.length})
          </Text>
          {snapshot.intelligence.alerts.length === 0 ? (
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              All systems balanced. Keep logging habits, meals, and spend to unlock correlations.
            </Text>
          ) : (
            snapshot.intelligence.alerts.slice(0, 5).map((alert) => (
              <View key={alert.id} style={[styles.alertRow, { borderTopColor: tokens.border }]}>
                <Text style={[styles.alertTitle, { color: tokens.foreground }]}>{alert.title}</Text>
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>{alert.description}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 13 },
  heroCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  scoreVal: { fontSize: 32, fontWeight: '800', letterSpacing: -0.6 },
  grid: { flexDirection: 'row', gap: 10 },
  pillarCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 12, gap: 4 },
  pillarVal: { fontSize: 22, fontWeight: '800' },
  meta: { fontSize: 12, lineHeight: 17 },
  alertRow: { borderTopWidth: 1, paddingTop: 8, gap: 2 },
  alertTitle: { fontSize: 13, fontWeight: '700' },
});
