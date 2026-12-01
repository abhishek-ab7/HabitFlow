import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react-native';
import {
  buildBillCalendarEventsMap,
  calculateCommitmentLedger,
  computeMonthEventTotals,
  getIstMonthKey,
  type CalendarEventItem,
  type CalendarEventKind,
} from '@habitflow/core';
import {
  useFinanceStore,
  useFitnessStore,
  useTaskStore,
  useUserSettingsStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, SectionHeader } from '../ui';
import { formatInr, formatMonthLabel, shiftMonthKey } from './finance-format';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getDaysInMonth(monthKey: string): { daysInMonth: number; firstWeekday: number } {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number.parseInt(yStr, 10) || new Date().getFullYear();
  const month = Number.parseInt(mStr, 10) || new Date().getMonth() + 1;
  return {
    daysInMonth: new Date(year, month, 0).getDate(),
    firstWeekday: new Date(year, month - 1, 1).getDay(),
  };
}

export function BillCalendar(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [monthKey, setMonthKey] = useState<string>(() => getIstMonthKey());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const recurringBills = useFinanceStore((s) => s.financeRecurringBills);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const monthlyCommitments = useFinanceStore((s) => s.monthlyCommitments);
  const creditCardStatements = useFinanceStore((s) => s.creditCardStatements);
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const updateRecurringBill = useFinanceStore((s) => s.updateRecurringBill);

  const tasks = useTaskStore((s) => s.tasks);
  const toggleTask = useTaskStore((s) => s.toggleTask);
  const supplementInventory = useFitnessStore((s) => s.supplementInventory);
  const supplementLogs = useFitnessStore((s) => s.supplementLogs);
  const isFitnessEnabled = useUserSettingsStore((s) => s.settings?.showFitness ?? true);

  const { daysInMonth, firstWeekday } = useMemo(() => getDaysInMonth(monthKey), [monthKey]);

  const commitmentLedgers = useMemo(
    () =>
      monthlyCommitments
        .filter((c) => c.isActive && !c.deletedAt)
        .map((c) => calculateCommitmentLedger(c, monthKey, transactions)),
    [monthlyCommitments, monthKey, transactions]
  );

  const eventsByDay = useMemo(
    () =>
      buildBillCalendarEventsMap({
        daysInMonth,
        selectedMonth: monthKey,
        recurringBills,
        emiTrackers,
        sipPlans,
        commitmentLedgers,
        creditCardStatements,
        accounts,
        transactions,
        tasks,
        isFitnessEnabled,
        supplementInventory,
        supplementLogs,
      }),
    [
      daysInMonth,
      monthKey,
      recurringBills,
      emiTrackers,
      sipPlans,
      commitmentLedgers,
      creditCardStatements,
      accounts,
      transactions,
      tasks,
      isFitnessEnabled,
      supplementInventory,
      supplementLogs,
    ]
  );

  const totals = useMemo(() => computeMonthEventTotals(eventsByDay), [eventsByDay]);

  const visibleEvents = useMemo<CalendarEventItem[]>(() => {
    if (selectedDay !== null) return eventsByDay.get(selectedDay) ?? [];
    const all: CalendarEventItem[] = [];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const list = eventsByDay.get(d);
      if (list) all.push(...list);
    }
    return all;
  }, [eventsByDay, selectedDay, daysInMonth]);

  const kindColor = (kind: CalendarEventKind): string => {
    if (kind === 'emi' || kind === 'credit_card' || kind === 'commitment') return tokens.destructive;
    if (kind === 'bill') return tokens.warning;
    if (kind === 'sip') return tokens.primary;
    return tokens.info;
  };

  const handleQuickAction = async (ev: CalendarEventItem) => {
    if (ev.isPaid) return;
    if (ev.kind === 'bill') {
      await updateRecurringBill(ev.sourceId, { lastPaidMonthKey: monthKey });
    } else if (ev.kind === 'health_task') {
      await toggleTask(ev.sourceId);
    }
  };

  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <View style={styles.container}>
      <Card style={styles.cardGap}>
        <View style={styles.monthBar}>
          <Pressable
            onPress={() => {
              setMonthKey((m) => shiftMonthKey(m, -1));
              setSelectedDay(null);
            }}
            style={[styles.navBtn, { borderColor: tokens.border, backgroundColor: tokens.background }]}
          >
            <ChevronLeft size={18} color={tokens.foreground} />
          </Pressable>
          <View style={styles.monthCenter}>
            <Text style={[styles.monthTitle, { color: tokens.foreground }]}>
              {formatMonthLabel(monthKey)}
            </Text>
            <Text style={[styles.monthSub, { color: tokens.mutedForeground }]}>
              {totals.count} scheduled · Due {formatInr(totals.totalDue)} · Paid {formatInr(totals.totalPaid)}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setMonthKey((m) => shiftMonthKey(m, 1));
              setSelectedDay(null);
            }}
            style={[styles.navBtn, { borderColor: tokens.border, backgroundColor: tokens.background }]}
          >
            <ChevronRight size={18} color={tokens.foreground} />
          </Pressable>
        </View>

        <View style={styles.weekHeader}>
          {WEEKDAYS.map((w, i) => (
            <Text key={`${w}-${i}`} style={[styles.weekCell, { color: tokens.mutedForeground }]}>
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {cells.map((day, idx) => {
            if (day === null) return <View key={`empty-${idx}`} style={styles.dayCell} />;
            const dayEvents = eventsByDay.get(day) ?? [];
            const isSelected = selectedDay === day;
            return (
              <Pressable
                key={day}
                onPress={() => setSelectedDay((prev) => (prev === day ? null : day))}
                style={[
                  styles.dayCell,
                  {
                    backgroundColor: isSelected ? tokens.primary : 'transparent',
                    borderColor: dayEvents.length > 0 ? tokens.border : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayNum,
                    { color: isSelected ? tokens.primaryForeground : tokens.foreground },
                  ]}
                >
                  {day}
                </Text>
                <View style={styles.dotRow}>
                  {dayEvents.slice(0, 3).map((ev) => (
                    <View
                      key={ev.id}
                      style={[
                        styles.dot,
                        { backgroundColor: ev.isPaid ? tokens.success : kindColor(ev.kind) },
                      ]}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={styles.cardGap}>
        <SectionHeader
          title={selectedDay ? `Day ${selectedDay} Schedule` : `All ${formatMonthLabel(monthKey)} Bills`}
          subtitle={`${visibleEvents.length} item${visibleEvents.length === 1 ? '' : 's'}`}
          action={
            selectedDay ? (
              <Chip label="Show All" onPress={() => setSelectedDay(null)} />
            ) : undefined
          }
        />

        {visibleEvents.length === 0 ? (
          <EmptyState
            icon={<CalendarDays size={22} color={tokens.mutedForeground} />}
            title="No scheduled obligations"
            subtitle="Add recurring bills, EMIs, SIPs, or credit card statements to see them on your calendar."
          />
        ) : (
          visibleEvents.map((ev, idx) => (
            <View
              key={ev.id}
              style={[
                styles.eventRow,
                idx > 0 ? { borderTopWidth: 1, borderTopColor: tokens.border } : undefined,
              ]}
            >
              <View style={[styles.dayBadge, { backgroundColor: tokens.muted }]}>
                <Text style={[styles.dayBadgeText, { color: tokens.foreground }]}>{ev.day}</Text>
              </View>
              <View style={styles.eventBody}>
                <Text style={[styles.eventTitle, { color: tokens.foreground }]} numberOfLines={1}>
                  {ev.title}
                </Text>
                <Text style={[styles.eventSub, { color: tokens.mutedForeground }]} numberOfLines={1}>
                  {ev.subtitle}
                </Text>
              </View>
              <View style={styles.eventRight}>
                {ev.amount > 0 ? (
                  <Text
                    style={[
                      styles.eventAmt,
                      { color: ev.isPaid ? tokens.success : tokens.foreground },
                    ]}
                  >
                    {formatInr(ev.amount)}
                  </Text>
                ) : null}
                {ev.isPaid ? (
                  <View style={styles.paidRow}>
                    <CheckCircle2 size={13} color={tokens.success} />
                    <Text style={[styles.paidText, { color: tokens.success }]}>Done</Text>
                  </View>
                ) : ev.kind === 'bill' || ev.kind === 'health_task' ? (
                  <Button
                    label="Mark"
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      void handleQuickAction(ev);
                    }}
                  />
                ) : (
                  <Text style={[styles.dueTag, { color: kindColor(ev.kind) }]}>Due</Text>
                )}
              </View>
            </View>
          ))
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.md },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthCenter: { flex: 1, alignItems: 'center', gap: 2 },
  monthTitle: { fontSize: 15, fontWeight: '800' },
  monthSub: { fontSize: 11 },
  weekHeader: { flexDirection: 'row' },
  weekCell: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    height: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dayNum: { fontSize: 12, fontWeight: '700' },
  dotRow: { flexDirection: 'row', gap: 2, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10 },
  dayBadge: {
    width: 30,
    height: 30,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBadgeText: { fontSize: 12, fontWeight: '800' },
  eventBody: { flex: 1, gap: 2 },
  eventTitle: { fontSize: 13, fontWeight: '700' },
  eventSub: { fontSize: 11 },
  eventRight: { alignItems: 'flex-end', gap: 4 },
  eventAmt: { fontSize: 13, fontWeight: '800' },
  paidRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  paidText: { fontSize: 11, fontWeight: '700' },
  dueTag: { fontSize: 11, fontWeight: '700' },
});
