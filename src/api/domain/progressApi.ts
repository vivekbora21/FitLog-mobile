import type { DateRangeParams } from '@fitlog/shared';
import type {
  BodyMeasurement,
  DailyLog,
  PersonalRecord,
  ProgressPhoto,
  PrTrendPoint,
  WeightEntry,
} from '../../types';
import { unwrapList, type HttpTransport } from '../http';

export function createProgressEndpoints(http: HttpTransport) {
  return {
    async getDailyLog(date: string): Promise<DailyLog | null> {
      const list = unwrapList<DailyLog>(await http.get('/progress/daily/', { date }));
      return list[0] ?? null;
    },

    async saveDailyLog(log: {
      date: string;
      steps?: number | null;
      sleep_hours?: number | null;
      sleep_quality?: number | null;
      energy_level?: number | null;
      recovery_notes?: string;
    }): Promise<DailyLog> {
      return http.post<DailyLog>('/progress/daily/', log);
    },

    async getWeights(params: DateRangeParams & { page?: number } = {}): Promise<WeightEntry[]> {
      return http.getAllPages<WeightEntry>('/progress/weight/', params as Record<string, unknown>);
    },

    async logWeight(date: string, weight_kg: number): Promise<WeightEntry> {
      return http.post<WeightEntry>('/progress/weight/', { date, weight_kg, notes: '' });
    },

    async updateWeight(id: string, weight_kg: number): Promise<WeightEntry> {
      return http.patch<WeightEntry>(`/progress/weight/${id}/`, { weight_kg });
    },

    async deleteWeight(id: string): Promise<void> {
      await http.delete(`/progress/weight/${id}/`);
    },

    async getPersonalRecords(): Promise<PersonalRecord[]> {
      return unwrapList(await http.get('/progress/prs/'));
    },

    async getPersonalRecordTrend(exerciseId: string): Promise<PrTrendPoint[]> {
      const res = await http.get<{ exercise_id: string; trend: PrTrendPoint[] }>(
        '/progress/pr-trend/',
        { exercise_id: exerciseId },
      );
      return res.trend;
    },

    async logPersonalRecord(data: {
      exercise: string;
      max_weight_kg: number;
      reps: number;
      achieved_at?: string;
    }): Promise<PersonalRecord> {
      return http.post<PersonalRecord>('/progress/prs/', data);
    },

    async deletePersonalRecord(id: string): Promise<void> {
      await http.delete(`/progress/prs/${id}/`);
    },

    async getBodyMeasurements(): Promise<BodyMeasurement[]> {
      return http.getAllPages<BodyMeasurement>('/progress/measurements/');
    },

    async logBodyMeasurement(data: {
      date: string;
      waist_cm?: number | null;
      chest_cm?: number | null;
      hips_cm?: number | null;
      arms_cm?: number | null;
      thighs_cm?: number | null;
      neck_cm?: number | null;
      shoulders_cm?: number | null;
      notes?: string;
    }): Promise<BodyMeasurement> {
      return http.post<BodyMeasurement>('/progress/measurements/', data);
    },

    async deleteBodyMeasurement(id: string): Promise<void> {
      await http.delete(`/progress/measurements/${id}/`);
    },

    async getProgressPhotosByDate(): Promise<{ date: string; photos: ProgressPhoto[] }[]> {
      return http.get<{ date: string; photos: ProgressPhoto[] }[]>('/progress/photos/by-date/');
    },

    async uploadProgressPhoto<T = unknown>(form: FormData): Promise<T> {
      return http.request<T>('/progress/photos/', {
        method: 'POST',
        body: form,
      });
    },

    async deleteProgressPhoto(id: string): Promise<void> {
      await http.delete(`/progress/photos/${id}/`);
    },
  };
}
