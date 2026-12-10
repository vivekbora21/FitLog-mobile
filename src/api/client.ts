import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getAccessToken, getRefreshToken, saveTokens, clearTokens, setAccessToken } from '../lib/secureStore';
import { normalizeWorkoutDay } from '../lib/workout';
import { parsePaginatedResponse, validateApiPayload, type DateRangeParams, type ApiErrorResponse } from '@fitlog/shared';
import type {
  User,
  DashboardStats,
  CalendarDayInfo,
  DayStatus,
  TargetsPayload,
  MacroTarget,
  NutritionDayResponse,
  NutritionHistoryResponse,
  CalorieBurnHistoryResponse,
  NutritionHistoryDay,
  JourneyPacingData,
  WorkoutSession,
  WorkoutSet,
  NutritionDay,
  MealEntry,
  Food,
  RecentFood,
  DailyLog,
  UserProfile,
  WeightEntry,
  PersonalRecord,
  PrTrendPoint,
  BodyMeasurement,
  Exercise,
  MuscleGroup,
  EquipmentType,
  RoutineExercise,
  BlueprintWorkoutExercise,
  JourneyMode,
  CardioEntry,
  CardioEntryPayload,
  Blueprint,
  TrainingSplit,
  PlanPreviewPayload,
  PlanPreviewResult,
  CreatePlanPayload,
  CreatePlanResponse,
  UpdatePlanWeekdaysResponse,
  RecommendedTargets,
  ProgramDay,
  WorkoutPlan,
  WorkoutDayView,
  LastPerformance,
  RecentExercise,
  WorkoutSessionPayload,
  GymDirectoryEntry,
  GymMembership,
} from '../types';

export type MealType = MealEntry['meal_type'];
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

export function resolveDefaultApiUrl(): string {
  // 0. A hosted (https) backend configured via env always wins
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
  if (configuredUrl && configuredUrl.startsWith('https://')) {
    return configuredUrl.replace(/\/$/, '');
  }

  // 1. If running on web browser, always target localhost or browser hostname
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location && window.location.hostname) {
      return `http://${window.location.hostname}:8000/api`;
    }
    return 'http://localhost:8000/api';
  }

  // 2. If running on native (Expo Go / physical phone / emulator)
  // Dynamically resolve the computer's LAN IP from the Expo Metro server URI
  const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest2?.extra?.expoClient?.hostUri;
  if (hostUri) {
    const hostIp = hostUri.split(':')[0];
    if (hostIp && hostIp !== 'localhost' && hostIp !== '127.0.0.1') {
      return `http://${hostIp}:8000/api`;
    }
  }

  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && !envUrl.includes('10.0.2.2')) {
    return envUrl.replace(/\/$/, '');
  }

  // Fallback for Android Studio emulator
  return Platform.OS === 'android' ? 'http://10.0.2.2:8000/api' : 'http://localhost:8000/api';
}

export const DEFAULT_API_URL = resolveDefaultApiUrl();

// User-facing copy for transport failures; the technical detail goes to the dev console.
export const OFFLINE_MESSAGE = "You're offline or the server can't be reached. Check your connection and try again.";
export const TIMEOUT_MESSAGE = 'The server is taking too long to respond. Please try again in a moment.';

export function isNetworkError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 408);
}

export class ApiError extends Error {
  status: number;
  data: ApiErrorResponse;

  constructor(message: string, status: number, data: ApiErrorResponse = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

// Reduces a DRF-style error value (string, ErrorDetail-ish object, or
// arbitrarily nested array/object of them) to a single display string.
function flattenError(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length > 0 ? flattenError(value[0]) : '';
  }
  if (value && typeof value === 'object') {
    const values = Object.values(value as Record<string, unknown>);
    return values.length > 0 ? flattenError(values[0]) : '';
  }
  return value == null ? '' : String(value);
}

export function extractErrorMessage(err: any): string {
  if (!err) return 'An unexpected error occurred. Please try again.';
  if (typeof err === 'string') return err;
  if (err instanceof ApiError) {
    if (isNetworkError(err)) return err.message;
    if (err.status >= 500) return 'Something went wrong on our side. Please try again shortly.';
  }
  if (err.data) {
    if (err.data.detail) return flattenError(err.data.detail);
    if (err.data.message) return flattenError(err.data.message);
    if (err.data.non_field_errors) return flattenError(err.data.non_field_errors);
    const firstKey = Object.keys(err.data)[0];
    if (firstKey) {
      const message = flattenError(err.data[firstKey]);
      if (message) return `${firstKey}: ${message}`;
    }
  }
  if (err.message) return err.message;
  return 'Failed to communicate with server.';
}

type UnauthorizedHandler = () => void;

// DRF list endpoints may be paginated ({ count, results }) or return a bare array.
function unwrapList<T>(data: T[] | { results?: T[] } | null | undefined): T[] {
  if (Array.isArray(data)) return data;
  return data?.results ?? [];
}

type PageResponse<T> = T[] | { results?: T[]; next?: string | null };

class ApiClient {
  private baseUrl: string = DEFAULT_API_URL;
  private unauthorizedHandler: UnauthorizedHandler | null = null;
  private isRefreshing: boolean = false;
  private refreshSubscribers: Array<(token: string | null) => void> = [];

  constructor() {
    this.baseUrl = resolveDefaultApiUrl();
  }

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  onUnauthorized(handler: UnauthorizedHandler) {
    this.unauthorizedHandler = handler;
  }

  // null tells waiting requests the refresh failed, so they reject instead of hanging.
  private onTokenRefreshed(token: string | null) {
    this.refreshSubscribers.forEach((cb) => cb(token));
    this.refreshSubscribers = [];
  }

  private addRefreshSubscriber(cb: (token: string | null) => void) {
    this.refreshSubscribers.push(cb);
  }

  private async request<T>(endpoint: string, options: RequestInit = {}, isRetry: boolean = false): Promise<T> {
    const formattedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${formattedEndpoint}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-API-Version': '1',
      ...(options.headers as Record<string, string>),
    };

    const token = await getAccessToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // The backend's TimezoneMiddleware resolves every "today"/calendar
    // boundary from this header (falling back to the stored profile
    // timezone, which nothing currently writes) — without it, streaks and
    // daily nutrition/workout totals compute against server UTC for any
    // user outside that zone.
    if (!headers['X-Timezone']) {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) headers['X-Timezone'] = tz;
      } catch {
        // Intl unavailable — middleware falls back to stored profile timezone.
      }
    }

    // Set a strict 10-second timeout so requests never load indefinitely
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });
    } catch (networkError: any) {
      if (__DEV__) console.warn(`[api] ${options.method ?? 'GET'} ${url} failed:`, networkError);
      if (networkError.name === 'AbortError') {
        throw new ApiError(TIMEOUT_MESSAGE, 408, networkError);
      }
      throw new ApiError(OFFLINE_MESSAGE, 0, {});
    } finally {
      clearTimeout(timeoutId);
    }

    if (response.status === 401 && !isRetry) {
      // Don't refresh on login endpoint itself
      if (endpoint.includes('/auth/login/')) {
        let errData = {};
        try {
          errData = await response.json();
        } catch {}
        throw new ApiError('Invalid email or password.', 401, errData);
      }

      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        await clearTokens();
        if (this.unauthorizedHandler) this.unauthorizedHandler();
        throw new ApiError('Authentication expired. Please log in again.', 401);
      }

      if (this.isRefreshing) {
        // Wait for current refresh to complete
        return new Promise<T>((resolve, reject) => {
          this.addRefreshSubscriber(async (newToken) => {
            if (!newToken) {
              return reject(new ApiError('Could not refresh session.', 401));
            }
            try {
              const retryHeaders = {
                ...headers,
                Authorization: `Bearer ${newToken}`,
              };
              // Same strict timeout as the main request path (above) — without it, a
              // hung retry-after-refresh would wait indefinitely instead of surfacing
              // the standard timeout error.
              const retryController = new AbortController();
              const retryTimeoutId = setTimeout(() => retryController.abort(), 10000);
              let retryRes: Response;
              try {
                retryRes = await fetch(url, { ...options, headers: retryHeaders, signal: retryController.signal });
              } catch (networkError: any) {
                if (networkError.name === 'AbortError') {
                  return reject(new ApiError(TIMEOUT_MESSAGE, 408, networkError));
                }
                return reject(new ApiError(OFFLINE_MESSAGE, 0, {}));
              } finally {
                clearTimeout(retryTimeoutId);
              }
              if (!retryRes.ok) {
                const errData = await retryRes.json().catch(() => ({}));
                return reject(new ApiError(`API Error: ${retryRes.status}`, retryRes.status, errData));
              }
              resolve((retryRes.status === 204 ? {} : await retryRes.json()) as T);
            } catch (err) {
              reject(err);
            }
          });
        });
      }

      this.isRefreshing = true;

      let refreshResponse: Response;
      try {
        refreshResponse = await fetch(`${this.baseUrl}/auth/refresh/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
      'X-API-Version': '1',
          },
          body: JSON.stringify({ refresh: refreshToken }),
        });
      } catch (networkError) {
        // Server unreachable: keep the tokens so the session survives until we're back online.
        this.isRefreshing = false;
        this.onTokenRefreshed(null);
        throw new ApiError(OFFLINE_MESSAGE, 0, {});
      }

      try {
        if (refreshResponse.status >= 500) {
          // Backend hiccup, not a verdict on the refresh token.
          this.isRefreshing = false;
          this.onTokenRefreshed(null);
          throw new ApiError(`Server error while refreshing session: ${refreshResponse.status}`, refreshResponse.status);
        }
        if (!refreshResponse.ok) {
          throw new Error('Refresh token invalid');
        }

        const refreshData = await refreshResponse.json();
        const newAccess = refreshData.access;
        await setAccessToken(newAccess);
        if (refreshData.refresh) {
          await saveTokens(newAccess, refreshData.refresh);
        }

        this.onTokenRefreshed(newAccess);
        this.isRefreshing = false;
      } catch (refreshErr) {
        if (refreshErr instanceof ApiError) throw refreshErr;
        this.isRefreshing = false;
        this.onTokenRefreshed(null);
        await clearTokens();
        if (this.unauthorizedHandler) this.unauthorizedHandler();
        throw new ApiError('Session expired. Please log in again.', 401, {});
      }

      // Retry the original request outside the try, so its errors never wipe the session
      return this.request<T>(endpoint, options, true);
    }

    if (!response.ok) {
      let errorBody: any = {};
      try {
        errorBody = await response.json();
      } catch {}
      const message = extractErrorMessage({ data: errorBody }) || `Request failed with status ${response.status}`;
      throw new ApiError(message, response.status, errorBody);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return validateApiPayload<T>(await response.json());
  }

  // Generic HTTP wrappers
  async get<T>(endpoint: string, params?: Record<string, any>): Promise<T> {
    let url = endpoint;
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null) {
          searchParams.append(key, String(val));
        }
      });
      const qs = searchParams.toString();
      if (qs) url += `?${qs}`;
    }
    return this.request<T>(url, { method: 'GET' });
  }

  async post<T>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async put<T>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }

  // --- Specific API Endpoints matching Backend ---

  // Auth
  async login(email: string, password: string): Promise<{ access: string; refresh: string }> {
    const data = await this.post<{ access: string; refresh: string }>('/auth/login/', { email: email.trim(), password });
    await saveTokens(data.access, data.refresh);
    return data;
  }

  async register(payload: { email: string; password: string; first_name: string; last_name: string }): Promise<{ user: any; tokens: { access: string; refresh: string } }> {
    const data = await this.post<{ user: any; tokens: { access: string; refresh: string } }>('/auth/register/', {
      ...payload,
      email: payload.email.trim(),
      first_name: payload.first_name.trim(),
      last_name: payload.last_name.trim(),
    });
    await saveTokens(data.tokens.access, data.tokens.refresh);
    return data;
  }

  async getMe(): Promise<User> {
    return this.get<User>('/auth/me/');
  }

  async logout(): Promise<void> {
    const refresh = await getRefreshToken();
    if (refresh) {
      // Best-effort: revoke the refresh token server-side so a leaked token or a
      // stale device can't keep refreshing after the user signs out. Local tokens
      // are cleared regardless, even if the request fails (offline logout must work).
      try {
        await this.post('/auth/logout/', { refresh });
      } catch {
        // Ignore — signing out locally must still succeed without connectivity.
      }
    }
    await clearTokens();
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await this.post('/auth/change-password/', { old_password: oldPassword, new_password: newPassword });
  }

  async requestPasswordReset(email: string): Promise<void> {
    await this.post('/auth/password-reset/', { email: email.trim() });
  }

  async confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    await this.post('/auth/password-reset/confirm/', { email: email.trim(), code: code.trim(), new_password: newPassword });
  }

  // Permanently deletes the account server-side, then drops local tokens.
  async deleteAccount(password: string): Promise<void> {
    await this.post('/auth/delete-account/', { password });
    await clearTokens();
  }

  // Returns the raw PDF bytes of the user's data export. Bypasses the generic
  // request() helper, which always parses JSON.
  async exportUserDataPdf(): Promise<Uint8Array> {
    const token = await getAccessToken();
    const response = await fetch(`${this.baseUrl}/auth/export-data/`, {
      headers: {
        Accept: 'application/pdf',
        'X-API-Version': '1',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) {
      throw new ApiError(`Export failed: ${response.status}`, response.status);
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  // Analytics & Dashboard
  async getDashboardStats(): Promise<DashboardStats> {
    return this.get<DashboardStats>('/analytics/dashboard/');
  }

  async getJourneyPacingStatus(): Promise<JourneyPacingData> {
    return this.get<JourneyPacingData>('/analytics/journey-status/');
  }

  async updateCalendarDayStatus(payload: {
    date: string;
    status: 'COMPLETED' | 'REST' | 'SKIPPED' | 'CLEAR';
    notes?: string;
  }): Promise<{ success: boolean; date: string; status: string; notes?: string }> {
    return this.post('/analytics/calendar-day-status/', payload);
  }

  async updateProgramDay(payload: {
    day_number: number;
    status: 'COMPLETED' | 'MISSED' | 'UPCOMING' | 'REST';
  }): Promise<{ success: boolean; day_number: number; status: string; current_day: number }> {
    return this.post('/workouts/sessions/update-program-day/', payload);
  }

  // Overrides which exercise fills a routine slot for one specific program day, without
  // mutating the shared Routine template. Sending the slot's own original exercise id
  // clears the override. Returns the updated ProgramDay (same shape as plan.days[]/today.today).
  async swapExercise(payload: {
    day_number: number;
    routine_exercise_id: string;
    exercise_id: string;
  }): Promise<ProgramDay> {
    return this.post<ProgramDay>('/workouts/sessions/swap-exercise/', payload);
  }

  // Manually rewrites one program day's full exercise list (sets/reps/rest/RPE/load/
  // notes, plus add/remove/reorder). Scoped to this day only -- does not mutate the
  // shared Routine template, which other days may reuse. Returns the updated ProgramDay.
  async editProgramDay(payload: {
    day_number: number;
    exercises: Array<{
      exercise_id: string;
      target_sets: number;
      target_reps: string;
      rest_seconds: number;
      target_rpe?: number | null;
      suggested_weight_kg?: number | null;
      focus?: string;
      notes?: string;
    }>;
  }): Promise<ProgramDay> {
    return this.post<ProgramDay>('/workouts/sessions/edit-program-day/', payload);
  }

  // Workouts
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
    return this.get('/workouts/sessions/today/');
  }

  async getWorkoutPlan(): Promise<WorkoutPlan> {
    const data = await this.get<WorkoutPlan>('/workouts/sessions/plan/');
    return { ...data, days: data.days.map((day) => normalizeWorkoutDay(day) as ProgramDay) };
  }

  async extendPlan(): Promise<{ success: boolean; plan_state: NonNullable<WorkoutPlan['plan_state']> }> {
    return this.post('/workouts/sessions/extend-plan/', {});
  }

  async declinePlanExtension(): Promise<{ success: boolean; plan_state: NonNullable<WorkoutPlan['plan_state']> }> {
    return this.post('/workouts/sessions/decline-plan-extension/', {});
  }

  async getWorkoutDay(dateKey: string): Promise<{ program: WorkoutPlan['program']; today: ProgramDay | null }> {
    return this.get('/workouts/sessions/today/', { date: dateKey });
  }

  // Whether the server already considers this date "done" (a real logged session, a
  // self-reported Completed day, or a completed program day) — used to decide whether
  // a local unfinished-workout draft is still safe to offer as "Resume".
  async getWorkoutDayStatus(dateKey: string): Promise<{
    date: string;
    has_session: boolean;
    session_id: string | null;
    self_reported_completed: boolean;
    program_day_completed: boolean;
    is_already_done: boolean;
  }> {
    return this.get('/workouts/sessions/day-status/', { date: dateKey });
  }

  // Guided plan builder
  async getBlueprints(): Promise<{ blueprints: Blueprint[] }> {
    return this.get<{ blueprints: Blueprint[] }>('/plans/blueprints/');
  }

  async getTrainingSplits(params?: { daysPerWeek?: number; equipment?: string }): Promise<{ splits: TrainingSplit[] }> {
    const query = new URLSearchParams();
    if (params?.daysPerWeek) query.set('days_per_week', String(params.daysPerWeek));
    if (params?.equipment) query.set('equipment_level', params.equipment);
    return this.get<{ splits: TrainingSplit[] }>(`/plans/splits/${query.toString() ? `?${query}` : ''}`);
  }

  // Spec v1.6 section 11.3 V-21: a 200 response here can be either a full
  // PlanRoadmap or a NoSupportedSplitResult (`can_start: false`, HTTP 200 --
  // not an error) -- use `isNoSupportedSplitResult()` to discriminate.
  async previewPlan(payload: PlanPreviewPayload): Promise<PlanPreviewResult> {
    return this.post<PlanPreviewResult>('/plans/preview/', payload);
  }

  async createPlan(payload: CreatePlanPayload): Promise<CreatePlanResponse> {
    return this.post<CreatePlanResponse>('/plans/', payload);
  }

  // Changes which weekdays are training/rest days on an already-active plan.
  // Only days the member hasn't reached yet are affected -- history is
  // never rewritten.
  async updatePlanWeekdays(programId: string, weekdays: number[]): Promise<UpdatePlanWeekdaysResponse> {
    return this.post<UpdatePlanWeekdaysResponse>(`/plans/${programId}/weekdays/`, { weekdays });
  }

  async recommendGoalWeight(payload: {
    mode: JourneyMode;
    current_weight_kg: number;
    height_cm: number;
    duration_days: number;
  }): Promise<{ goal_weight_kg: number }> {
    return this.post<{ goal_weight_kg: number }>('/plans/recommended-goal-weight/', payload);
  }

  async getWorkoutSessions(): Promise<WorkoutSession[]> {
    return unwrapList(await this.get('/workouts/sessions/'));
  }

  // Full session history (all pages), for client-side volume-trend charting.
  async getAllWorkoutSessions(): Promise<WorkoutSession[]> {
    return this.getAllPages<WorkoutSession>('/workouts/sessions/');
  }

  async getCalorieBurnHistory(days: number = 30): Promise<CalorieBurnHistoryResponse> {
    return this.get<CalorieBurnHistoryResponse>('/workouts/calorie-history/', { days });
  }

  async getRoutines(): Promise<any[]> {
    return unwrapList(await this.get('/workouts/routines/'));
  }

  // Nutrition
  async getNutrition(dateStr: string = 'today'): Promise<NutritionDayResponse> {
    return this.get<NutritionDayResponse>(`/nutrition/${dateStr}/`);
  }

  async getNutritionHistory(days: number = 30, range: DateRangeParams = {}): Promise<NutritionHistoryResponse> {
    return this.get<NutritionHistoryResponse>('/nutrition-history/', { days, ...range });
  }

  async getMacroTargets(): Promise<TargetsPayload> {
    return this.get<TargetsPayload>('/nutrition/macro-targets/');
  }

  async updateMacroTargets(payload: Partial<MacroTarget>): Promise<TargetsPayload> {
    return this.put<TargetsPayload>('/nutrition/macro-targets/', payload);
  }

  // Recalculates calories/macros from the profile (BMR -> TDEE -> goal) and saves them.
  async getRecommendedTargets(): Promise<RecommendedTargets> {
    return this.get<RecommendedTargets>('/nutrition/macro-targets/recommended/');
  }

  async applyRecommendedTargets(): Promise<MacroTarget> {
    return this.post<MacroTarget>('/nutrition/macro-targets/recommended/');
  }

  async updateWater(dateStr: string, waterMl: number, idempotencyKey?: string): Promise<NutritionDay> {
    return this.patch<NutritionDay>(`/nutrition/${dateStr}/`, {
      water_consumed_ml: Math.max(0, waterMl),
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
    });
  }

  // Pass `food` + `servings` to have the server compute macros; otherwise send name + calories explicitly.
  async addMeal(meal: {
    meal_type: MealType;
    date: string;
    name?: string;
    food?: string;
    servings?: number;
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    idempotency_key?: string;
  }): Promise<MealEntry> {
    return this.post<MealEntry>('/nutrition/meals/', meal);
  }

  // With a food, the server recomputes macros from `servings`; free-text meals send values directly.
  async updateMeal(
    mealId: string,
    patch: Partial<Pick<MealEntry, 'meal_type' | 'name' | 'servings' | 'calories' | 'protein_g' | 'carbs_g' | 'fat_g'>>
  ): Promise<MealEntry> {
    return this.patch<MealEntry>(`/nutrition/meals/${mealId}/`, patch);
  }

  async deleteMeal(mealId: string): Promise<void> {
    await this.delete(`/nutrition/meals/${mealId}/`);
  }

  async searchFoods(search: string = ''): Promise<Food[]> {
    return unwrapList(await this.get('/nutrition/foods/', { search }));
  }

  async getRecentFoods(): Promise<RecentFood[]> {
    return unwrapList(await this.get('/nutrition/recent-foods/'));
  }

  async repeatYesterday(date: string, mealType?: MealType): Promise<{ copied_count: number }> {
    return this.post('/nutrition/repeat-yesterday/', { date, meal_type: mealType });
  }

  // Workouts (write)
  async getWorkoutSessionsPage(page: number, range: DateRangeParams = {}): Promise<{ results: WorkoutSession[]; next: string | null }> {
    const data = await this.get<unknown>('/workouts/sessions/', { page, ...range });
    const parsed = parsePaginatedResponse<WorkoutSession>(data);
    return { results: parsed.results, next: parsed.next };
  }

  async getWorkoutSession(id: string): Promise<WorkoutSession> {
    return this.get<WorkoutSession>(`/workouts/sessions/${id}/`);
  }

  async createWorkoutSession(session: WorkoutSessionPayload): Promise<WorkoutSession> {
    return this.post<WorkoutSession>('/workouts/sessions/', session);
  }

  // Replaces the session's exercises and sets; the server rebuilds affected PRs.
  async updateWorkoutSession(id: string, session: Omit<WorkoutSessionPayload, 'routine'>): Promise<WorkoutSession> {
    return this.put<WorkoutSession>(`/workouts/sessions/${id}/`, session);
  }

  // Partial update from the post-save completion screen (rating/note only).
  // Omitting `exercises` leaves existing sets untouched — see WorkoutSessionSerializer.update,
  // which only replaces exercises/sets when the `exercises` key is present in the body.
  async completeWorkoutSession(id: string, patch: { overall_rpe?: number | null; notes?: string }): Promise<WorkoutSession> {
    return this.patch<WorkoutSession>(`/workouts/sessions/${id}/`, patch);
  }

  async getLastPerformance(exerciseIds: string[], excludeSession?: string): Promise<Record<string, LastPerformance>> {
    if (exerciseIds.length === 0) return {};
    return this.get('/workouts/sessions/last-performance/', {
      exercises: exerciseIds.join(','),
      exclude_session: excludeSession,
    });
  }

  async getRecentExercises(): Promise<RecentExercise[]> {
    return this.get<RecentExercise[]>('/workouts/sessions/recent-exercises/');
  }

  async searchExercises(search: string, muscle?: string): Promise<Exercise[]> {
    return unwrapList(await this.get('/exercises/', { search: search || undefined, muscle }));
  }

  async getMuscleGroups(): Promise<MuscleGroup[]> {
    return unwrapList(await this.get('/muscle-groups/'));
  }

  async getEquipmentTypes(): Promise<EquipmentType[]> {
    return unwrapList(await this.get('/equipment-types/'));
  }

  async createExercise(data: { name: string; primary_muscle: string; equipment: string }): Promise<Exercise> {
    return this.post<Exercise>('/exercises/', data);
  }

  async deleteWorkoutSession(id: string): Promise<void> {
    await this.delete(`/workouts/sessions/${id}/`);
  }

  // Time-based exercises (treadmill, cycling, rowing, etc.) log here instead of as reps/weight sets.
  async createCardioEntry(entry: CardioEntryPayload): Promise<CardioEntry> {
    return this.post<CardioEntry>('/workouts/cardio/', entry);
  }

  async getCardioEntries(): Promise<CardioEntry[]> {
    return unwrapList(await this.get('/workouts/cardio/'));
  }

  async deleteCardioEntry(id: string): Promise<void> {
    await this.delete(`/workouts/cardio/${id}/`);
  }

  // Daily log (steps / sleep / energy) — POST upserts by date on the server.
  async getDailyLog(date: string): Promise<DailyLog | null> {
    const list = unwrapList<DailyLog>(await this.get('/progress/daily/', { date }));
    return list[0] ?? null;
  }

  async saveDailyLog(log: {
    date: string;
    steps?: number | null;
    sleep_hours?: number | null;
    sleep_quality?: number | null;
    energy_level?: number | null;
    recovery_notes?: string;
  }): Promise<DailyLog> {
    return this.post<DailyLog>('/progress/daily/', log);
  }

  // Profile
  async updateMe(payload: {
    first_name?: string;
    last_name?: string;
    profile?: Partial<
      Pick<UserProfile, 'height_cm' | 'weight_kg' | 'activity_level' | 'fitness_goal' | 'sex' | 'date_of_birth' | 'timezone'>
    >;
  }): Promise<User> {
    return this.patch<User>('/auth/me/', payload);
  }

  // Follows every page of a DRF list endpoint (default PAGE_SIZE=20) instead of
  // reading page 1 only. The Progress screen derives starting weight, net change,
  // and the chart's "ALL" range from the complete history, so silently dropping
  // entries beyond the first page corrupts those calculations for long histories.
  // Backend response shape is untouched either way (bare array or {results, next}).
  private async getAllPages<T>(endpoint: string, params: Record<string, any> = {}): Promise<T[]> {
    const all: T[] = [];
    let page = 1;
    for (;;) {
      const data = await this.get<PageResponse<T>>(endpoint, { ...params, page });
      if (Array.isArray(data)) {
        all.push(...data);
        break;
      }
      all.push(...(data.results ?? []));
      if (!data.next) break;
      page += 1;
    }
    return all;
  }

  // Progress
  async getWeights(params: DateRangeParams & { page?: number } = {}): Promise<WeightEntry[]> {
    return this.getAllPages<WeightEntry>('/progress/weight/', params);
  }

  async logWeight(date: string, weight_kg: number): Promise<WeightEntry> {
    return this.post<WeightEntry>('/progress/weight/', { date, weight_kg, notes: '' });
  }

  async updateWeight(id: string, weight_kg: number): Promise<WeightEntry> {
    return this.patch<WeightEntry>(`/progress/weight/${id}/`, { weight_kg });
  }

  async deleteWeight(id: string): Promise<void> {
    await this.delete(`/progress/weight/${id}/`);
  }

  async getPersonalRecords(): Promise<PersonalRecord[]> {
    return unwrapList(await this.get('/progress/prs/'));
  }

  async getPersonalRecordTrend(exerciseId: string): Promise<PrTrendPoint[]> {
    const res = await this.get<{ exercise_id: string; trend: PrTrendPoint[] }>('/progress/pr-trend/', {
      exercise_id: exerciseId,
    });
    return res.trend;
  }

  async logPersonalRecord(data: {
    exercise: string;
    max_weight_kg: number;
    reps: number;
    achieved_at?: string;
  }): Promise<PersonalRecord> {
    return this.post<PersonalRecord>('/progress/prs/', data);
  }

  async deletePersonalRecord(id: string): Promise<void> {
    await this.delete(`/progress/prs/${id}/`);
  }

  async getBodyMeasurements(): Promise<BodyMeasurement[]> {
    return this.getAllPages<BodyMeasurement>('/progress/measurements/');
  }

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
    return this.post<BodyMeasurement>('/progress/measurements/', data);
  }

  async deleteBodyMeasurement(id: string): Promise<void> {
    await this.delete(`/progress/measurements/${id}/`);
  }

  // ─── Progress Photos ────────────────────────────────────────────────────────

  async getProgressPhotosByDate(): Promise<{ date: string; photos: any[] }[]> {
    return this.get<{ date: string; photos: any[] }[]>('/progress/photos/by-date/');
  }

  async uploadProgressPhoto<T = unknown>(form: FormData): Promise<T> {
    const token = await getAccessToken();
    const url = `${this.baseUrl}/progress/photos/`;
    const response = await fetch(url, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new ApiError(`Upload failed: ${response.status}`, response.status, data);
    }
    return validateApiPayload<T>(await response.json());
  }

  async deleteProgressPhoto(id: string): Promise<void> {
    await this.delete(`/progress/photos/${id}/`);
  }

  // Gyms & Memberships

  // Browse all gyms (not just the caller's own) for self-service joining.
  async getGymDirectory(search?: string): Promise<GymDirectoryEntry[]> {
    return unwrapList(await this.get('/gyms/directory/', search ? { search } : undefined));
  }

  // Self-join as an ACTIVE MEMBER, without needing an owner-issued invitation.
  async joinGym(gymId: string): Promise<GymMembership> {
    return this.post<GymMembership>('/memberships/join/', { gym: gymId });
  }

  // Accepts a gym invitation token; the signed-in user's email must match the invite.
  async acceptInvitation(token: string): Promise<GymMembership> {
    return this.post<GymMembership>(`/invitations/${token}/accept/`);
  }
}

export const api = new ApiClient();
