import type {
  Blueprint,
  CreatePlanPayload,
  CreatePlanResponse,
  DashboardStats,
  JourneyMode,
  JourneyPacingData,
  PlanPreviewPayload,
  PlanPreviewResult,
  TrainingSplit,
  UpdatePlanWeekdaysResponse,
} from '../../types';
import type { HttpTransport } from '../http';

export function createPlansAndAnalyticsEndpoints(http: HttpTransport) {
  return {
    async getDashboardStats(): Promise<DashboardStats> {
      return http.get<DashboardStats>('/analytics/dashboard/');
    },

    async getJourneyPacingStatus(): Promise<JourneyPacingData> {
      return http.get<JourneyPacingData>('/analytics/journey-status/');
    },

    async updateCalendarDayStatus(payload: {
      date: string;
      status: 'COMPLETED' | 'REST' | 'SKIPPED' | 'CLEAR';
      notes?: string;
    }): Promise<{ success: boolean; date: string; status: string; notes?: string }> {
      return http.post('/analytics/calendar-day-status/', payload);
    },

    async getBlueprints(): Promise<{ blueprints: Blueprint[] }> {
      return http.get<{ blueprints: Blueprint[] }>('/plans/blueprints/');
    },

    async getTrainingSplits(params?: {
      daysPerWeek?: number;
      equipment?: string;
    }): Promise<{ splits: TrainingSplit[] }> {
      const query = new URLSearchParams();
      if (params?.daysPerWeek) query.set('days_per_week', String(params.daysPerWeek));
      if (params?.equipment) query.set('equipment_level', params.equipment);
      return http.get<{ splits: TrainingSplit[] }>(
        `/plans/splits/${query.toString() ? `?${query}` : ''}`,
      );
    },

    async previewPlan(payload: PlanPreviewPayload): Promise<PlanPreviewResult> {
      return http.post<PlanPreviewResult>('/plans/preview/', payload);
    },

    async createPlan(payload: CreatePlanPayload): Promise<CreatePlanResponse> {
      return http.post<CreatePlanResponse>('/plans/', payload);
    },

    async updatePlanWeekdays(
      programId: string,
      weekdays: number[],
    ): Promise<UpdatePlanWeekdaysResponse> {
      return http.post<UpdatePlanWeekdaysResponse>(`/plans/${programId}/weekdays/`, { weekdays });
    },

    async recommendGoalWeight(payload: {
      mode: JourneyMode;
      current_weight_kg: number;
      height_cm: number;
      duration_days: number;
    }): Promise<{ goal_weight_kg: number }> {
      return http.post<{ goal_weight_kg: number }>('/plans/recommended-goal-weight/', payload);
    },
  };
}
