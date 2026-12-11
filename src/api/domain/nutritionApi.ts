import type { DateRangeParams } from '@fitlog/shared';
import type {
  Food,
  MacroTarget,
  MealEntry,
  NutritionDay,
  NutritionDayResponse,
  NutritionHistoryResponse,
  RecentFood,
  RecommendedTargets,
  TargetsPayload,
} from '../../types';
import { unwrapList, type HttpTransport } from '../http';

export type MealType = MealEntry['meal_type'];

export function createNutritionEndpoints(http: HttpTransport) {
  return {
    async getNutrition(dateStr: string = 'today'): Promise<NutritionDayResponse> {
      return http.get<NutritionDayResponse>(`/nutrition/${dateStr}/`);
    },

    async getNutritionHistory(
      days: number = 30,
      range: DateRangeParams = {},
    ): Promise<NutritionHistoryResponse> {
      return http.get<NutritionHistoryResponse>('/nutrition-history/', { days, ...range });
    },

    async getMacroTargets(): Promise<TargetsPayload> {
      return http.get<TargetsPayload>('/nutrition/macro-targets/');
    },

    async updateMacroTargets(payload: Partial<MacroTarget>): Promise<TargetsPayload> {
      return http.put<TargetsPayload>('/nutrition/macro-targets/', payload);
    },

    async getRecommendedTargets(): Promise<RecommendedTargets> {
      return http.get<RecommendedTargets>('/nutrition/macro-targets/recommended/');
    },

    async applyRecommendedTargets(): Promise<MacroTarget> {
      return http.post<MacroTarget>('/nutrition/macro-targets/recommended/');
    },

    async updateWater(
      dateStr: string,
      waterMl: number,
      idempotencyKey?: string,
    ): Promise<NutritionDay> {
      return http.patch<NutritionDay>(`/nutrition/${dateStr}/`, {
        water_consumed_ml: Math.max(0, waterMl),
        ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      });
    },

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
      return http.post<MealEntry>('/nutrition/meals/', meal);
    },

    async updateMeal(
      mealId: string,
      patch: Partial<
        Pick<MealEntry, 'meal_type' | 'name' | 'servings' | 'calories' | 'protein_g' | 'carbs_g' | 'fat_g'>
      >,
    ): Promise<MealEntry> {
      return http.patch<MealEntry>(`/nutrition/meals/${mealId}/`, patch);
    },

    async deleteMeal(mealId: string): Promise<void> {
      await http.delete(`/nutrition/meals/${mealId}/`);
    },

    async searchFoods(search: string = ''): Promise<Food[]> {
      return unwrapList(await http.get('/nutrition/foods/', { search }));
    },

    async getRecentFoods(): Promise<RecentFood[]> {
      return unwrapList(await http.get('/nutrition/recent-foods/'));
    },

    async repeatYesterday(date: string, mealType?: MealType): Promise<{ copied_count: number }> {
      return http.post('/nutrition/repeat-yesterday/', { date, meal_type: mealType });
    },
  };
}
