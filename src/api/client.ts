import type {
  CalendarDayInfo,
  DayStatus,
  LastPerformance,
  ProgramDay,
  RecentExercise,
  WorkoutDayView,
  WorkoutPlan,
  WorkoutSessionPayload,
} from '../types';
import { HttpTransport, type UnauthorizedHandler } from './http';
import { createAuthEndpoints } from './domain/authApi';
import { createGymEndpoints } from './domain/gymApi';
import { createNutritionEndpoints, type MealType } from './domain/nutritionApi';
import { createPlansAndAnalyticsEndpoints } from './domain/plansApi';
import { createProgressEndpoints } from './domain/progressApi';
import { createWorkoutEndpoints } from './domain/workoutApi';

export { ApiError, extractErrorMessage } from './http';
export type { MealType };
export type {
  CalendarDayInfo,
  DayStatus,
  ProgramDay,
  WorkoutPlan,
  WorkoutDayView,
  LastPerformance,
  RecentExercise,
  WorkoutSessionPayload,
};

const http = new HttpTransport();

export const api = {
  setBaseUrl: (url: string) => http.setBaseUrl(url),
  getBaseUrl: () => http.getBaseUrl(),
  onUnauthorized: (handler: UnauthorizedHandler) => http.onUnauthorized(handler),
  get: <T>(endpoint: string, params?: Record<string, unknown>) => http.get<T>(endpoint, params),
  post: <T>(endpoint: string, body?: unknown) => http.post<T>(endpoint, body),
  put: <T>(endpoint: string, body?: unknown) => http.put<T>(endpoint, body),
  patch: <T>(endpoint: string, body?: unknown) => http.patch<T>(endpoint, body),
  delete: <T>(endpoint: string) => http.delete<T>(endpoint),
  ...createAuthEndpoints(http),
  ...createPlansAndAnalyticsEndpoints(http),
  ...createWorkoutEndpoints(http),
  ...createNutritionEndpoints(http),
  ...createProgressEndpoints(http),
  ...createGymEndpoints(http),
};
