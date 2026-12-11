import { parsePaginatedResponse, type DateRangeParams } from '@fitlog/shared';
import { normalizeWorkoutDay, type NormalizedWorkoutDay } from '../../lib/workout';
import type {
  CalorieBurnHistoryResponse,
  CardioEntry,
  CardioEntryPayload,
  EquipmentType,
  Exercise,
  LastPerformance,
  MuscleGroup,
  ProgramDay,
  RecentExercise,
  Routine,
  RoutineExercise,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSessionPayload,
} from '../../types';
import { unwrapList, type HttpTransport } from '../http';

export function createWorkoutEndpoints(http: HttpTransport) {
  return {
    async swapExercise(payload: {
      day_number: number;
      routine_exercise_id: string;
      exercise_id: string;
    }): Promise<ProgramDay> {
      return http.post<ProgramDay>('/workouts/sessions/swap-exercise/', payload);
    },

    async editProgramDay(payload: {
      day_number: number;
      exercises: {
        exercise_id: string;
        target_sets: number;
        target_reps: string;
        rest_seconds: number;
        target_rpe?: number | null;
        suggested_weight_kg?: number | null;
        focus?: string;
        notes?: string;
      }[];
    }): Promise<ProgramDay> {
      return http.post<ProgramDay>('/workouts/sessions/edit-program-day/', payload);
    },

    async getTodaysWorkout(): Promise<{
      program?: {
        id: string;
        name: string;
        mode: string;
        mode_label: string;
        current_day: number;
        duration_days: number;
        start_date?: string | null;
        original_end_date?: string | null;
        effective_end_date?: string | null;
      } | null;
      plan_state?: WorkoutPlan['plan_state'];
      today?: {
        id: string;
        day_number: number;
        label: string;
        status: string;
        is_optional: boolean;
        routine?: string;
        routine_details?: {
          id: string;
          name: string;
          exercises?: RoutineExercise[];
        };
      } | null;
    }> {
      const data = await http.get<{
        program?: WorkoutPlan['program'];
        plan_state?: WorkoutPlan['plan_state'];
        today?: NormalizedWorkoutDay | null;
      }>('/workouts/sessions/today/');
      return {
        ...data,
        today: data.today ? (normalizeWorkoutDay(data.today) as ProgramDay) : null,
      } as Awaited<ReturnType<ReturnType<typeof createWorkoutEndpoints>['getTodaysWorkout']>>;
    },

    async getWorkoutPlan(): Promise<WorkoutPlan> {
      const data = await http.get<WorkoutPlan>('/workouts/sessions/plan/');
      return { ...data, days: data.days.map((day) => normalizeWorkoutDay(day) as ProgramDay) };
    },

    async getWorkoutDay(dateKey: string): Promise<{ program: WorkoutPlan['program']; today: ProgramDay | null }> {
      const data = await http.get<{ program: WorkoutPlan['program']; today: ProgramDay | null }>(
        '/workouts/sessions/today/',
        { date: dateKey },
      );
      return {
        ...data,
        today: data.today ? (normalizeWorkoutDay(data.today as NormalizedWorkoutDay) as ProgramDay) : null,
      };
    },

    async getWorkoutDayStatus(dateKey: string): Promise<{
      date: string;
      has_session: boolean;
      session_id: string | null;
      self_reported_completed: boolean;
      program_day_completed: boolean;
      is_already_done: boolean;
    }> {
      return http.get('/workouts/sessions/day-status/', { date: dateKey });
    },

    async updateProgramDay(payload: {
      day_number: number;
      status: 'COMPLETED' | 'MISSED' | 'UPCOMING' | 'REST';
    }): Promise<{ success: boolean; day_number: number; status: string; current_day: number }> {
      return http.post('/workouts/sessions/update-program-day/', payload);
    },

    async extendPlan(): Promise<{ success: boolean; plan_state: NonNullable<WorkoutPlan['plan_state']> }> {
      return http.post('/workouts/sessions/extend-plan/', {});
    },

    async declinePlanExtension(): Promise<{ success: boolean; plan_state: NonNullable<WorkoutPlan['plan_state']> }> {
      return http.post('/workouts/sessions/decline-plan-extension/', {});
    },

    async getWorkoutSessions(): Promise<WorkoutSession[]> {
      return unwrapList(await http.get('/workouts/sessions/'));
    },

    async getAllWorkoutSessions(): Promise<WorkoutSession[]> {
      return http.getAllPages<WorkoutSession>('/workouts/sessions/');
    },

    async getCalorieBurnHistory(days: number = 30): Promise<CalorieBurnHistoryResponse> {
      return http.get<CalorieBurnHistoryResponse>('/workouts/calorie-history/', { days });
    },

    async getRoutines(): Promise<Routine[]> {
      return unwrapList<Routine>(await http.get('/workouts/routines/'));
    },

    async getWorkoutSessionsPage(
      page: number,
      range: DateRangeParams = {},
    ): Promise<{ results: WorkoutSession[]; next: string | null }> {
      const data = await http.get<unknown>('/workouts/sessions/', { page, ...range });
      const parsed = parsePaginatedResponse<WorkoutSession>(data);
      return { results: parsed.results, next: parsed.next };
    },

    async getWorkoutSession(id: string): Promise<WorkoutSession> {
      return http.get<WorkoutSession>(`/workouts/sessions/${id}/`);
    },

    async createWorkoutSession(session: WorkoutSessionPayload): Promise<WorkoutSession> {
      return http.post<WorkoutSession>('/workouts/sessions/', session);
    },

    async updateWorkoutSession(
      id: string,
      session: Omit<WorkoutSessionPayload, 'routine'>,
    ): Promise<WorkoutSession> {
      return http.put<WorkoutSession>(`/workouts/sessions/${id}/`, session);
    },

    async completeWorkoutSession(
      id: string,
      patch: { overall_rpe?: number | null; notes?: string },
    ): Promise<WorkoutSession> {
      return http.patch<WorkoutSession>(`/workouts/sessions/${id}/`, patch);
    },

    async getLastPerformance(
      exerciseIds: string[],
      excludeSession?: string,
    ): Promise<Record<string, LastPerformance>> {
      if (exerciseIds.length === 0) return {};
      return http.get('/workouts/sessions/last-performance/', {
        exercises: exerciseIds.join(','),
        exclude_session: excludeSession,
      });
    },

    async getRecentExercises(): Promise<RecentExercise[]> {
      return http.get<RecentExercise[]>('/workouts/sessions/recent-exercises/');
    },

    async searchExercises(search: string, muscle?: string): Promise<Exercise[]> {
      return unwrapList(await http.get('/exercises/', { search: search || undefined, muscle }));
    },

    async getMuscleGroups(): Promise<MuscleGroup[]> {
      return unwrapList(await http.get('/muscle-groups/'));
    },

    async getEquipmentTypes(): Promise<EquipmentType[]> {
      return unwrapList(await http.get('/equipment-types/'));
    },

    async createExercise(data: {
      name: string;
      primary_muscle: string;
      equipment: string;
    }): Promise<Exercise> {
      return http.post<Exercise>('/exercises/', data);
    },

    async deleteWorkoutSession(id: string): Promise<void> {
      await http.delete(`/workouts/sessions/${id}/`);
    },

    async createCardioEntry(entry: CardioEntryPayload): Promise<CardioEntry> {
      return http.post<CardioEntry>('/workouts/cardio/', entry);
    },

    async getCardioEntries(): Promise<CardioEntry[]> {
      return unwrapList(await http.get('/workouts/cardio/'));
    },

    async deleteCardioEntry(id: string): Promise<void> {
      await http.delete(`/workouts/cardio/${id}/`);
    },
  };
}
