import { describe, expect, it } from 'vitest';
import {
  areTemplatesContentEqual,
  buildPreviousPerformanceIndex,
  buildTemplateFormFromSession,
  computeDraftCompletedVolume,
  createDraftExercise,
  createDraftSet,
  createWorkoutDraft,
  createWorkoutDraftFromSession,
  createWorkoutDraftFromTemplate,
  evaluateDraftForFinish,
  formatPreviousSetLabel,
  getPreviousSetForDraftPosition,
  isSessionEligibleForHistoryActions,
  parseWorkoutDraft,
  serializeWorkoutDraft,
  validateDraftSetInput,
  type WorkoutSession,
  type WorkoutTemplate,
} from '../../index';

describe('Workout draft serialization, validation, and checked-set filtering', () => {
  it('serializes and parses a workout draft with account isolation and schema guards', () => {
    const draft = createWorkoutDraft({
      userId: 'user-a',
      date: '2026-12-28',
      title: 'Push Day',
      workoutType: 'push',
      durationInput: '55',
      rpeInput: '8',
      notes: 'Felt strong',
      exercises: [
        createDraftExercise('Bench Press', [
          createDraftSet({ weightInput: '62.', repsInput: '10', isWarmup: false, completed: false }),
          createDraftSet({ weightInput: '0', repsInput: '12', isWarmup: false, completed: true }),
        ]),
      ],
    });

    const raw = serializeWorkoutDraft(draft);
    const restored = parseWorkoutDraft(raw, 'user-a');
    expect(restored).not.toBeNull();
    expect(restored?.workoutId).toBe(draft.workoutId);
    expect(restored?.date).toBe('2026-12-28');
    expect(restored?.exercises[0].sets[0].weightInput).toBe('62.');
    expect(restored?.exercises[0].sets[1].completed).toBe(true);

    // Account isolation
    expect(parseWorkoutDraft(raw, 'user-b')).toBeNull();
    // Corrupt JSON
    expect(parseWorkoutDraft('{bad json', 'user-a')).toBeNull();
    // Unsupported schema version
    expect(parseWorkoutDraft(JSON.stringify({ ...draft, version: 99 }), 'user-a')).toBeNull();
  });

  it('validates partial decimals, blank inputs, 0 kg bodyweight, and positive integer reps', () => {
    expect(validateDraftSetInput({ weightInput: '62.5', repsInput: '8' })).toEqual({
      valid: true,
      weightKg: 62.5,
      reps: 8,
    });
    expect(validateDraftSetInput({ weightInput: '0', repsInput: '15' })).toEqual({
      valid: true,
      weightKg: 0,
      reps: 15,
    });
    expect(validateDraftSetInput({ weightInput: '62.', repsInput: '8' }).valid).toBe(false);
    expect(validateDraftSetInput({ weightInput: '', repsInput: '8' }).valid).toBe(false);
    expect(validateDraftSetInput({ weightInput: '-5', repsInput: '8' }).valid).toBe(false);
    expect(validateDraftSetInput({ weightInput: '60', repsInput: '0' }).valid).toBe(false);
    expect(validateDraftSetInput({ weightInput: '60', repsInput: '8.5' }).valid).toBe(false);
  });

  it('evaluates finish states and excludes unchecked sets and empty exercises from history and volume', () => {
    const draft = createWorkoutDraft({
      userId: 'user-a',
      date: '2026-12-28',
      title: 'Push Day',
      exercises: [
        createDraftExercise('Bench Press', [
          createDraftSet({ weightInput: '40', repsInput: '10', isWarmup: true, completed: true }),
          createDraftSet({ weightInput: '62.5', repsInput: '10', isWarmup: false, completed: true }),
          createDraftSet({ weightInput: '62.5', repsInput: '8', isWarmup: false, completed: false }),
        ]),
        createDraftExercise('Lateral Raises', [
          createDraftSet({ weightInput: '10', repsInput: '15', isWarmup: false, completed: false }),
        ]),
      ],
    });

    const evalResult = evaluateDraftForFinish(draft);
    expect(evalResult.status).toBe('confirm_unchecked');
    expect(evalResult.completedSets).toBe(2);
    expect(evalResult.uncheckedSets).toBe(2);
    // Lateral Raises had 0 checked sets so it is excluded; Bench Press keeps only its 2 checked sets
    expect(evalResult.completedExercises).toHaveLength(1);
    expect(evalResult.completedExercises[0].sets).toEqual([
      { reps: 10, weightKg: 40, isWarmup: true },
      { reps: 10, weightKg: 62.5, isWarmup: undefined },
    ]);
    // Volume excludes warm-ups and unchecked sets
    expect(evalResult.completedVolumeKg).toBe(625);
    expect(computeDraftCompletedVolume(draft.exercises)).toBe(625);
  });

  it('returns no_checked_sets when a workout has sets and none are checked, and ready when 0 exercises', () => {
    const uncheckedDraft = createWorkoutDraft({
      userId: 'user-a',
      date: '2026-12-28',
      exercises: [
        createDraftExercise('Squat', [
          createDraftSet({ weightInput: '80', repsInput: '5', completed: false }),
        ]),
      ],
    });
    expect(evaluateDraftForFinish(uncheckedDraft).status).toBe('no_checked_sets');

    const cardioDraft = createWorkoutDraft({
      userId: 'user-a',
      date: '2026-12-28',
      workoutType: 'cardio',
      exercises: [],
    });
    expect(evaluateDraftForFinish(cardioDraft).status).toBe('ready');
  });
});

describe('Template copying, history repetition, and template conversion immutability', () => {
  const sampleTemplate: WorkoutTemplate = {
    id: 'tpl-push',
    userId: 'user-a',
    name: 'Push Day',
    workoutType: 'push',
    notes: 'Control eccentric',
    exercises: [
      {
        name: 'Bench Press',
        notes: 'Pause at chest',
        sets: [
          { reps: 10, weightKg: 40, isWarmup: true },
          { reps: 8, weightKg: null, isWarmup: false },
          { reps: null, weightKg: 0, isWarmup: false },
        ],
      },
    ],
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
  };

  it('copies template targets into an independent draft preserving blank vs 0 kg and unchecked state', () => {
    const draft = createWorkoutDraftFromTemplate(sampleTemplate, 'user-a', '2026-12-28');
    expect(draft.title).toBe('Push Day');
    expect(draft.sourceTemplateId).toBe('tpl-push');
    expect(draft.exercises[0].notes).toBe('Pause at chest');
    expect(draft.exercises[0].sets.map((s) => [s.weightInput, s.repsInput, s.isWarmup, s.completed])).toEqual([
      ['40', '10', true, false],
      ['', '8', false, false],
      ['0', '', false, false],
    ]);

    // Mutating copy must never change the source template
    draft.exercises[0].sets[0].weightInput = '100';
    draft.exercises[0].name = 'Changed';
    expect(sampleTemplate.exercises[0].sets[0].weightKg).toBe(40);
    expect(sampleTemplate.exercises[0].name).toBe('Bench Press');
  });

  it('repeats a historical session on a fresh date with unchecked sets and converts it to a clean template', () => {
    const mondaySession: WorkoutSession = {
      id: 'ws-mon',
      userId: 'user-a',
      date: '2026-12-21',
      title: 'Monday Push',
      workoutType: 'push',
      durationMinutes: 52,
      estimatedCaloriesBurned: 312,
      rpe: 9,
      notes: 'Great pump',
      source: 'manual',
      exercises: [
        {
          name: 'Bench Press',
          notes: 'Wide grip',
          sets: [
            { reps: 10, weightKg: 60, isWarmup: false },
            { reps: 12, weightKg: 0, isWarmup: false },
          ],
        },
      ],
      createdAt: '2026-12-21T08:00:00.000Z',
      updatedAt: '2026-12-21T08:00:00.000Z',
    };

    expect(isSessionEligibleForHistoryActions(mondaySession)).toBe(true);
    expect(isSessionEligibleForHistoryActions({ ...mondaySession, exercises: [] })).toBe(false);

    const repeated = createWorkoutDraftFromSession(mondaySession, 'user-a', '2026-12-25');
    expect(repeated.date).toBe('2026-12-25');
    expect(repeated.workoutId).not.toBe(mondaySession.id);
    expect(repeated.exercises[0].sets.every((s) => s.completed === false)).toBe(true);
    expect(repeated.exercises[0].sets[0].weightInput).toBe('60');
    expect(repeated.exercises[0].sets[1].weightInput).toBe('0');

    // Mutating repeated draft does not mutate history
    repeated.exercises[0].sets[0].weightInput = '90';
    expect(mondaySession.exercises[0].sets[0].weightKg).toBe(60);

    const tplForm = buildTemplateFormFromSession(mondaySession);
    expect(tplForm.name).toBe('Monday Push');
    expect(tplForm.exercises[0].sets[1].weightKg).toBe(0);
    expect('durationMinutes' in tplForm).toBe(false);
    expect('rpe' in tplForm).toBe(false);
    expect('estimatedCaloriesBurned' in tplForm).toBe(false);
    expect('date' in tplForm).toBe(false);

    // Content equality check preserves 0 vs null distinction
    expect(
      areTemplatesContentEqual(
        { ...sampleTemplate, exercises: [{ name: 'Pushup', sets: [{ reps: 15, weightKg: 0, isWarmup: false }] }] },
        { ...sampleTemplate, exercises: [{ name: 'Pushup', sets: [{ reps: 15, weightKg: null, isWarmup: false }] }] }
      )
    ).toBe(false);
  });
});

describe('Previous performance matching across routines and edge cases', () => {
  const sessions: WorkoutSession[] = [
    {
      id: 'ws-mon',
      userId: 'user-a',
      date: '2026-12-21',
      title: 'Push Day',
      workoutType: 'push',
      durationMinutes: 50,
      source: 'manual',
      exercises: [
        {
          name: 'Bench Press',
          sets: [
            { weightKg: 40, reps: 10, isWarmup: true },
            { weightKg: 60, reps: 10 },
            { weightKg: 60, reps: 8 },
            { weightKg: 60, reps: 8 },
          ],
        },
        {
          name: 'Push-Ups',
          sets: [{ weightKg: 0, reps: 20 }],
        },
      ],
      createdAt: '2026-12-21T07:00:00.000Z',
      updatedAt: '2026-12-21T07:00:00.000Z',
    },
    {
      id: 'ws-thu-early',
      userId: 'user-a',
      date: '2026-12-24',
      title: 'Upper Body AM',
      workoutType: 'upper',
      durationMinutes: 45,
      source: 'manual',
      exercises: [
        {
          name: '  bench PRESS ',
          sets: [{ weightKg: 62.5, reps: 8 }],
        },
      ],
      createdAt: '2026-12-24T06:00:00.000Z',
      updatedAt: '2026-12-24T06:00:00.000Z',
    },
    {
      id: 'ws-thu-late',
      userId: 'user-a',
      date: '2026-12-24',
      title: 'Upper Body PM',
      workoutType: 'upper',
      durationMinutes: 45,
      source: 'manual',
      exercises: [
        {
          name: 'Bench Press',
          sets: [{ weightKg: 65, reps: 6 }],
        },
        // Repeated occurrence of the same exercise within one session combines in display order
        {
          name: 'bench press',
          sets: [{ weightKg: 65, reps: 5 }],
        },
      ],
      createdAt: '2026-12-24T18:00:00.000Z',
      updatedAt: '2026-12-24T18:00:00.000Z',
    },
    {
      id: 'ws-deleted',
      userId: 'user-a',
      date: '2026-12-25',
      title: 'Deleted Session',
      workoutType: 'push',
      durationMinutes: 30,
      source: 'manual',
      deletedAt: '2026-12-25T10:00:00.000Z',
      exercises: [{ name: 'Bench Press', sets: [{ weightKg: 100, reps: 1 }] }],
      createdAt: '2026-12-25T09:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    },
    {
      id: 'ws-empty-import',
      userId: 'user-a',
      date: '2026-12-25',
      title: 'Health Connect Import',
      workoutType: 'strength',
      durationMinutes: 40,
      source: 'health_connect',
      exercises: [],
      createdAt: '2026-12-25T11:00:00.000Z',
      updatedAt: '2026-12-25T11:00:00.000Z',
    },
  ];

  it('picks Thursday PM over Monday and Thursday AM, combines repeated exercise occurrences, and never backfills missing sets', () => {
    const fridayIndex = buildPreviousPerformanceIndex(sessions, '2026-12-25');
    const draftExercises = [
      createDraftExercise('Bench Press', [
        createDraftSet({ weightInput: '40', repsInput: '10', isWarmup: true }),
        createDraftSet({ weightInput: '65', repsInput: '6', isWarmup: false }),
        createDraftSet({ weightInput: '65', repsInput: '5', isWarmup: false }),
        createDraftSet({ weightInput: '65', repsInput: '5', isWarmup: false }),
      ]),
      createDraftExercise('Push-Ups', [
        createDraftSet({ weightInput: '0', repsInput: '20', isWarmup: false }),
      ]),
      createDraftExercise('Brand New Exercise', [
        createDraftSet({ weightInput: '10', repsInput: '10', isWarmup: false }),
      ]),
    ];

    // Thursday PM had NO warm-up set, so warm-up 1 must be dash (never backfilled from Monday!)
    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(fridayIndex, draftExercises, 0, 0))).toBe('—');
    // Working sets 1 & 2 come from Thursday PM's combined occurrences
    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(fridayIndex, draftExercises, 0, 1))).toBe('65 kg × 6');
    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(fridayIndex, draftExercises, 0, 2))).toBe('65 kg × 5');
    // Working set 3 was missing on Thursday PM -> dash (never backfilled from Monday's 3rd set!)
    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(fridayIndex, draftExercises, 0, 3))).toBe('—');
    // 0 kg preserved explicitly
    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(fridayIndex, draftExercises, 1, 0))).toBe('0 kg × 20');
    // No prior history -> dash
    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(fridayIndex, draftExercises, 2, 0))).toBe('—');
  });

  it('supports backdated workouts by ignoring sessions after the workout date', () => {
    const tuesdayIndex = buildPreviousPerformanceIndex(sessions, '2026-12-22');
    const draftExercises = [
      createDraftExercise('Bench Press', [
        createDraftSet({ weightInput: '40', repsInput: '10', isWarmup: true }),
        createDraftSet({ weightInput: '60', repsInput: '10', isWarmup: false }),
      ]),
    ];

    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(tuesdayIndex, draftExercises, 0, 0))).toBe('40 kg × 10');
    expect(formatPreviousSetLabel(getPreviousSetForDraftPosition(tuesdayIndex, draftExercises, 0, 1))).toBe('60 kg × 10');
  });
});
