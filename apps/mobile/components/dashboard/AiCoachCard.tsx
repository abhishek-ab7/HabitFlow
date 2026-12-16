import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { RefreshCw, Sparkles, WifiOff } from 'lucide-react-native';
import type { CoachSwarmOutput } from '@habitflow/ai-contracts';
import { getIstIsoDate } from '@habitflow/core';
import {
  getControllersRuntime,
  hasControllersRuntime,
  usePlatform,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, Chip, SectionHeader } from '../ui';

const COACH_CACHE_KEY_PREFIX = 'habitflow_coach_briefing_v1_';

interface CachedCoachBriefing {
  date: string;
  briefing: CoachSwarmOutput;
  cachedAt: string;
}

export interface AiCoachCardProps {
  todayIso?: string;
  displayName: string;
  unfinishedTasksCount: number;
  habitNames: string[];
}

function readCachedBriefing(todayIso: string): CachedCoachBriefing | null {
  if (!hasControllersRuntime()) return null;
  try {
    const raw = getControllersRuntime().kv.getItem(`${COACH_CACHE_KEY_PREFIX}${todayIso}`);
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as CachedCoachBriefing;
    if (parsed?.date === todayIso && parsed.briefing?.focus) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedBriefing(todayIso: string, briefing: CoachSwarmOutput): void {
  if (!hasControllersRuntime()) return;
  try {
    const payload: CachedCoachBriefing = {
      date: todayIso,
      briefing,
      cachedAt: new Date().toISOString(),
    };
    void Promise.resolve(getControllersRuntime().kv.setItem(
      `${COACH_CACHE_KEY_PREFIX}${todayIso}`,
      JSON.stringify(payload)
    )).catch(() => undefined);
  } catch {
    // Cache write failures are non-fatal
  }
}

export function AiCoachCard({
  todayIso = getIstIsoDate(),
  displayName,
  unfinishedTasksCount,
  habitNames,
}: AiCoachCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api, capabilities, sensory } = usePlatform();

  const [briefing, setBriefing] = useState<CoachSwarmOutput | null>(() =>
    readCachedBriefing(todayIso)?.briefing ?? null
  );
  const [fromCache, setFromCache] = useState<boolean>(() =>
    Boolean(readCachedBriefing(todayIso))
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchBriefing = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh) {
        const cached = readCachedBriefing(todayIso);
        if (cached) {
          setBriefing(cached.briefing);
          setFromCache(true);
          return;
        }
      }

      if (!capabilities.isOnline()) {
        const cached = readCachedBriefing(todayIso);
        if (cached) {
          setBriefing(cached.briefing);
          setFromCache(true);
          setErrorMsg(null);
        } else {
          setErrorMsg('Offline — connect to fetch your daily AI Coach briefing.');
        }
        return;
      }

      setIsLoading(true);
      setErrorMsg(null);
      try {
        const result = await api.coachBriefing({
          userData: { userName: displayName },
          context: {
            todayIso,
            unfinishedTasks: unfinishedTasksCount,
            todaysHabits: habitNames.slice(0, 6),
            mode: 'briefing',
          },
          forceRefresh,
        });
        setBriefing(result);
        setFromCache(false);
        writeCachedBriefing(todayIso, result);
      } catch (err) {
        const cached = readCachedBriefing(todayIso);
        if (cached) {
          setBriefing(cached.briefing);
          setFromCache(true);
        } else {
          setErrorMsg(
            err instanceof Error && err.message
              ? err.message
              : 'AI Coach is taking a breather. Tap refresh to retry.'
          );
        }
      } finally {
        setIsLoading(false);
      }
    },
    [api, capabilities, displayName, todayIso, unfinishedTasksCount, habitNames]
  );

  useEffect(() => {
    void fetchBriefing(false);
  }, [fetchBriefing]);

  const handleRefresh = useCallback(() => {
    sensory.trigger('tap');
    void fetchBriefing(true);
  }, [sensory, fetchBriefing]);

  return (
    <Card surface="card" domain="ai" style={styles.card}>
      <SectionHeader
        title="AI Coach Briefing"
        domain="ai"
        icon={<Sparkles size={17} color={tokens.primary} />}
        subtitle={fromCache ? 'Cached offline in SQLite' : 'Personalized for today'}
        action={
          <Pressable
            onPress={handleRefresh}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="Refresh AI Coach briefing"
            android_ripple={{ color: tokens.accent }}
            style={[
              styles.refreshBtn,
              { backgroundColor: tokens.secondary, borderColor: tokens.border },
            ]}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={tokens.primary} />
            ) : (
              <RefreshCw size={15} color={tokens.foreground} />
            )}
          </Pressable>
        }
      />

      {briefing ? (
        <View style={styles.body}>
          <View style={styles.focusRow}>
            <Sparkles size={15} color={tokens.primary} style={styles.sparkIcon} />
            <Text style={[styles.focusText, { color: tokens.foreground }]}>
              {briefing.focus}
            </Text>
          </View>

          {briefing.quote ? (
            <Text style={[styles.quote, { color: tokens.mutedForeground }]}>
              “{briefing.quote}”
            </Text>
          ) : null}

          {briefing.quickWins && briefing.quickWins.length > 0 ? (
            <View style={styles.chipsWrap}>
              {briefing.quickWins.slice(0, 3).map((win, idx) => (
                <Chip key={`${idx}-${win}`} label={win} style={styles.winChip} />
              ))}
            </View>
          ) : null}
        </View>
      ) : isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={tokens.primary} />
          <Text style={[styles.hintText, { color: tokens.mutedForeground }]}>
            Preparing your daily briefing…
          </Text>
        </View>
      ) : (
        <View style={styles.loadingRow}>
          <WifiOff size={15} color={tokens.mutedForeground} />
          <Text style={[styles.hintText, { color: tokens.mutedForeground }]}>
            {errorMsg ?? 'Tap refresh to generate your daily coaching focus.'}
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  body: {
    gap: SPACING.sm,
  },
  focusRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  sparkIcon: {
    marginTop: 2,
  },
  focusText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  quote: {
    fontSize: 12,
    fontStyle: 'italic',
    lineHeight: 18,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
    marginTop: 2,
  },
  winChip: {
    paddingVertical: 4,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  hintText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
});
