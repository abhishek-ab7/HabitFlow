import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FitnessPageContent } from '../FitnessPageContent';
import { GymWorkoutTab } from '../GymWorkoutTab';
import { db } from '@/lib/db';
import { useFitnessStore } from '@/lib/stores/fitness';
import { useHabitStore } from '@/lib/stores/habit-store';
import { STARTER_INDIAN_STAPLES } from '@/lib/fitness/meal-estimator';

vi.mock('@/providers/auth-provider', () => ({
  useAuth: () => ({
    user: { id: 'user-fit-1', email: 'fit@example.com' },
    isLoading: false,
    isAuthenticated: true,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe('/fitness Page & 5-Tab Shell RTL Smoke', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const nowIso = '2026-11-24T10:00:00.000Z';

    useFitnessStore.setState({
      hasLoaded: true,
      currentUserId: 'user-fit-1',
      profile: {
        id: 'prof_1',
        userId: 'user-fit-1',
        currentWeightKg: 74,
        targetWeightKg: 68,
        calorieTarget: 2000,
        proteinTargetG: 130,
        waterTargetMl: 3000,
        stepsTarget: 8000,
        sleepTargetHours: 7.5,
        lowEnergyCalorieCeiling: 2250,
        lowEnergyStepsTarget: 3500,
        activityLevel: 'moderate',
        goalType: 'fat_loss',
        dietPreference: 'non_veg',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      dailyLogs: [],
      mealTemplates: STARTER_INDIAN_STAPLES.map((s, idx) => ({
        ...s,
        id: `tpl_${idx}`,
        userId: 'user-fit-1',
        order: idx,
        createdAt: nowIso,
        updatedAt: nowIso,
      })),
      mealLogs: [],
      workoutSessions: [],
      workoutTemplates: [],
      workoutTemplateConflicts: [],
      activeWorkoutDraft: null,
      draftOwnerUserId: null,
      draftHydrated: false,
      draftSaveStatus: 'idle',
      draftSaveError: null,
      draftRecoveryPromptVisible: false,
      isFinishingDraft: false,
      supplementInventory: [
        {
          id: 'sup_whey',
          userId: 'user-fit-1',
          name: 'Whey Isolate',
          category: 'protein',
          unitLabel: 'scoop',
          totalServings: 30,
          remainingServings: 24,
          dailyDosage: 1,
          costInr: 1500,
          proteinPerServingG: 24,
          anchorBlock: 'gym',
          lowStockThresholdDays: 7,
          isActive: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      supplementLogs: [],
      loadFitnessData: vi.fn().mockResolvedValue(undefined),
    } as Partial<ReturnType<typeof useFitnessStore.getState>> as never);

    useHabitStore.setState({
      habits: [
        {
          id: 'h_quit',
          userId: 'user-fit-1',
          name: 'No Junk Food',
          category: 'health',
          targetDaysPerWeek: 7,
          polarity: 'quit',
          anchorBlock: 'night',
          autoTrackRule: 'zero_junk_today',
          archived: false,
          order: 0,
          createdAt: nowIso,
        },
      ],
      completions: [],
    });
  });

  it('renders all 5 fitness tabs and switches cleanly across Fuel, Body, Workouts, Supplements & Routines', async () => {
    render(<FitnessPageContent />);

    // Default tab: Fuel & Check-In
    expect(screen.getByText(/Body, Fuel & Fitness/i)).toBeInTheDocument();
    expect(screen.getByTestId('low-energy-toggle')).toBeInTheDocument();
    expect(screen.getByText('4 Boiled Eggs')).toBeInTheDocument();

    // Tab 2: Body Trends
    fireEvent.click(screen.getByRole('tab', { name: /Body Trends/i }));
    expect(await screen.findByText(/7-Day Rolling Average Weight/i)).toBeInTheDocument();

    // Tab 3: Workouts
    fireEvent.click(screen.getByRole('tab', { name: /Workouts/i }));
    expect(await screen.findByText(/Log Gym \/ Training Session/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Push' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '90s' })).toBeInTheDocument();

    // Tab 4: Supplements
    fireEvent.click(screen.getByRole('tab', { name: /Supplements/i }));
    expect(await screen.findByText(/Supplement Stock & Protein ROI/i)).toBeInTheDocument();
    expect(screen.getAllByText('Whey Isolate').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Boiled Eggs/i).length).toBeGreaterThanOrEqual(2);

    // Tab 5: Routines & Quit
    fireEvent.click(screen.getByRole('tab', { name: /Routines & Quit/i }));
    expect(await screen.findByText(/Anti-Habits \("Quit" Trackers\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Morning Anchor/i)).toBeInTheDocument();
    expect(screen.getByText(/Night Shutdown/i)).toBeInTheDocument();
  }, 15000);

  it('recovers unfinished workout across remounts, shows previous sets across routines, confirms unchecked sets, and supports templates & history actions', async () => {
    await Promise.all([
      db.workoutDrafts.clear(),
      db.workoutSessions.clear(),
      db.workoutTemplates.clear(),
      db.workoutTemplateConflicts.clear(),
    ]);

    // Seed 22 historical workouts including Monday Push Day and Thursday Upper Body
    const historySessions = [
      {
        id: 'ws-thu',
        userId: 'user-fit-1',
        date: '2026-12-24',
        title: 'Thursday Upper Body',
        workoutType: 'upper' as const,
        durationMinutes: 45,
        exercises: [
          {
            name: 'Bench Press',
            sets: [
              { weightKg: 65, reps: 6 },
              { weightKg: 65, reps: 5 },
            ],
          },
        ],
        source: 'manual',
        createdAt: '2026-12-24T10:00:00.000Z',
        updatedAt: '2026-12-24T10:00:00.000Z',
      },
      {
        id: 'ws-mon',
        userId: 'user-fit-1',
        date: '2026-12-21',
        title: 'Monday Push Day',
        workoutType: 'push' as const,
        durationMinutes: 50,
        exercises: [
          {
            name: 'Bench Press',
            sets: [
              { weightKg: 60, reps: 10 },
              { weightKg: 60, reps: 8 },
            ],
          },
        ],
        source: 'manual',
        createdAt: '2026-12-21T10:00:00.000Z',
        updatedAt: '2026-12-21T10:00:00.000Z',
      },
      ...Array.from({ length: 20 }, (_, i) => ({
        id: `ws-older-${i}`,
        userId: 'user-fit-1',
        date: `2026-11-${String(20 - i).padStart(2, '0')}`,
        title: `Older Session ${i + 1}`,
        workoutType: 'strength' as const,
        durationMinutes: 40,
        exercises: [{ name: 'Squat', sets: [{ weightKg: 80, reps: 5 }] }],
        source: 'manual',
        createdAt: `2026-11-${String(20 - i).padStart(2, '0')}T08:00:00.000Z`,
        updatedAt: `2026-11-${String(20 - i).padStart(2, '0')}T08:00:00.000Z`,
      })),
    ];

    useFitnessStore.setState({
      workoutSessions: historySessions,
      workoutTemplates: [
        {
          id: 'tpl-push',
          userId: 'user-fit-1',
          name: 'Push Routine',
          workoutType: 'push',
          notes: null,
          exercises: [
            {
              name: 'Bench Press',
              sets: [
                { weightKg: 62.5, reps: 10, isWarmup: false },
                { weightKg: 62.5, reps: 8, isWarmup: false },
              ],
            },
          ],
          createdAt: '2026-12-20T08:00:00.000Z',
          updatedAt: '2026-12-20T08:00:00.000Z',
        },
      ],
    });

    const { unmount } = render(<GymWorkoutTab selectedDate="2026-12-25" userId="user-fit-1" />);

    // History pagination shows 20 initially and exposes Show more for older sessions
    expect(screen.getByRole('button', { name: /Show more \(2 older\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show more \(2 older\)/i }));
    expect(screen.getByText('Older Session 20')).toBeInTheDocument();

    // Repeat Monday Push Day -> prefilled with 60 kg × 10, Previous column shows Thursday's 65 kg × 6
    fireEvent.click(screen.getByRole('button', { name: 'Repeat Monday Push Day' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Monday Push Day')).toBeInTheDocument();
    });
    expect(screen.getByText('65 kg × 6')).toBeInTheDocument();
    expect(screen.getByText('65 kg × 5')).toBeInTheDocument();

    // Check only set 1, leave set 2 unchecked
    const set1Checkbox = screen.getByRole('checkbox', {
      name: /Mark Bench Press working set 1 completed/i,
    });
    fireEvent.click(set1Checkbox);
    expect(set1Checkbox).toBeChecked();

    // Flush & unmount (simulate switching tabs to Fuel and returning)
    await useFitnessStore.getState().flushWorkoutDraft();
    unmount();

    // Reset hydrated flag as if page reloaded, then remount
    useFitnessStore.setState({ activeWorkoutDraft: null, draftHydrated: false });
    render(<GymWorkoutTab selectedDate="2026-12-25" userId="user-fit-1" />);

    expect(await screen.findByText(/Resume unfinished workout: Monday Push Day/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Resume$/i }));

    // Starting a template while a draft is active prompts Resume vs Discard
    fireEvent.click(screen.getByRole('button', { name: 'Start Push Routine' }));
    expect(screen.getByText(/Workout already in progress/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Resume current/i }));
    expect(screen.getByDisplayValue('Monday Push Day')).toBeInTheDocument();

    // Finish with 1 unchecked set prompts Review vs Save 1 completed set
    fireEvent.click(screen.getByRole('button', { name: /Finish & Save/i }));
    expect(screen.getByText(/1 unchecked set/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save 1 completed set/i }));

    await waitFor(async () => {
      expect(useFitnessStore.getState().activeWorkoutDraft).toBeNull();
      expect(await db.workoutDrafts.get('user-fit-1')).toBeUndefined();
    });

    const saved = useFitnessStore.getState().workoutSessions.find((s) => s.date === '2026-12-25');
    expect(saved).toBeDefined();
    expect(saved?.exercises[0].sets).toEqual([{ reps: 10, weightKg: 60, isWarmup: undefined }]);
  }, 45000);
});
