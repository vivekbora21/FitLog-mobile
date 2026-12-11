export interface UserProfile {
  id: string;
  date_of_birth?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  sex?: 'MALE' | 'FEMALE' | '';
  activity_level?: 'SEDENTARY' | 'LIGHT' | 'MODERATE' | 'HIGH' | 'ATHLETE';
  fitness_goal: string;
  unit_preference: string;
  timezone?: string;
  bio: string;
}

export type GymMembershipStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'INACTIVE' | 'REMOVED';
export type GymMembershipJoinMethod = 'SELF_JOIN' | 'INVITATION' | 'JOIN_REQUEST' | 'ADMIN_ASSIGNMENT';

export interface GymMembership {
  id: string;
  user?: User;
  gym?: string;
  gym_id?: string;
  gym_name?: string;
  gym_slug?: string;
  branch?: string | null;
  branch_name?: string | null;
  role: 'OWNER' | 'TRAINER' | 'MEMBER';
  status: GymMembershipStatus;
  join_method?: GymMembershipJoinMethod;
  suspended_at?: string | null;
  ended_at?: string | null;
  removal_reason?: string;
  created_by_name?: string | null;
  updated_by_name?: string | null;
  share_workouts_with_trainers: boolean;
  share_progress_with_trainers: boolean;
  share_nutrition_with_trainers?: boolean;
  share_body_measurements?: boolean;
  created_at?: string;
}

export interface User {
  id: string | number;
  email: string;
  phone?: string;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  avatar_url?: string | null;
  profile?: UserProfile;
  memberships: GymMembership[];
  role: 'SUPER_ADMIN' | 'USER' | 'GYM_OWNER' | 'TRAINER';
}

export interface MuscleGroup {
  id: string;
  name: string;
  slug: string;
}

export interface EquipmentType {
  id: string;
  name: string;
  slug: string;
}

export interface Exercise {
  id: string;
  name: string;
  slug: string;
  gym?: string | null;
  gym_name?: string | null;
  primary_muscle: string;
  primary_muscle_name: string;
  /** Slug of the primary muscle group; 'cardio' marks a time-based exercise (treadmill, cycling, etc.). */
  primary_muscle_slug: string;
  secondary_muscles: string[];
  equipment: string;
  equipment_name: string;
  instructions: string;
  video_url?: string | null;
  /** Metabolic Equivalent of Task, used to estimate calories burned from duration. */
  met_value?: number | null;
  is_global: boolean;
  /** The member's own movement (editable by them only). */
  is_custom?: boolean;
}

export interface RoutineExercise {
  id: string;
  exercise: string;
  exercise_name: string;
  primary_muscle: string;
  /** Metabolic Equivalent of Task of `exercise`, used to estimate calories burned from duration. */
  met_value?: number | null;
  order: number;
  target_sets: number;
  target_reps: string;
  rest_seconds: number;
  notes: string;
  target_rpe?: number | null;
  suggested_weight_kg?: number | null;
  focus?: string;
  progression?: ProgressionRecommendation | null;
  /**
   * Per-program-day override of which exercise fills this routine slot (see
   * ProgramDayExerciseSwap on the backend). Null when the day is using the
   * routine's recommended exercise as-is. target_sets/target_reps/etc. above
   * always describe the original prescription; only exercise identity changes.
   */
  swap?: {
    id: string;
    exercise: string;
    exercise_name: string;
    primary_muscle: string | null;
    met_value?: number | null;
  } | null;
}

/** Server-computed next-session prescription (backend/workouts/progression.py). */
export interface ProgressionRecommendation {
  action: 'START' | 'HOLD' | 'INCREASE';
  recommended_weight_kg: number | null;
  target_reps: number[];
  note: string;
  last_session: { date: string; weight_kg: number; reps: number[] } | null;
}

export interface Routine {
  id: string;
  name: string;
  description: string;
  gym?: string | null;
  user?: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  is_gym_template: boolean;
  exercises: RoutineExercise[];
  created_at: string;
  updated_at: string;
}

export interface WorkoutSet {
  id?: string;
  set_number: number;
  set_type: 'WARMUP' | 'NORMAL' | 'DROP' | 'FAILURE';
  weight_kg: number;
  reps: number;
  rpe?: number | null;
  rir?: number | null;
  completed: boolean;
  duration_seconds?: number | null;
  distance_km?: number | null;
  incline_percent?: number | null;
  speed_kmh?: number | null;
  resistance_level?: number | null;
  calories?: number | null;
  heart_rate?: number | null;
  intensity?: string;
}

export interface WorkoutExercise {
  id?: string;
  exercise: string;
  exercise_name: string;
  primary_muscle: string;
  order: number;
  rest_seconds: number;
  notes: string;
  sets: WorkoutSet[];
}

export interface WorkoutSession {
  id: string;
  user: string;
  user_email: string;
  user_name: string;
  gym?: string | null;
  gym_name?: string | null;
  assigned_workout?: string | null;
  routine?: string | null;
  title: string;
  started_at: string;
  completed_at?: string | null;
  duration_seconds: number;
  overall_rpe?: number | null;
  notes: string;
  exercises: WorkoutExercise[];
  total_volume_kg: number;
  /** Sum of each completed set's estimated calories; null if none were recorded. */
  total_calories?: number | null;
  created_at: string;
}

export interface AssignedWorkout {
  id: string;
  gym: string;
  gym_name: string;
  trainer: string;
  trainer_name: string;
  client: string;
  client_name: string;
  routine: string;
  routine_name: string;
  routine_details?: Routine;
  scheduled_date: string;
  status: 'PENDING' | 'COMPLETED' | 'SKIPPED';
  trainer_feedback: string;
  feedback_date?: string | null;
  created_at: string;
}

export interface MealEntry {
  id: string;
  meal_type: 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
  name: string;
  food?: string | null;
  servings?: number;
  quantity?: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  time_logged: string;
}

export interface RecentFood {
  id: string;
  food_id?: string | null;
  name: string;
  serving_label: string;
  serving_grams?: number | null;
  quantity: number;
  servings: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  meal_type: 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
  is_custom: boolean;
  last_logged_date: string;
}

export interface Food {
  id: string;
  name: string;
  serving_label: string;
  serving_grams?: number | null;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  is_custom: boolean;
}

export type RecommendedTargets =
  | { available: false; missing: string[] }
  | {
      available: true;
      inputs: { weight_kg: number; weight_source: string; height_cm: number; age_years: number; sex: string; activity_level: string };
      bmr: number;
      activity_factor: number;
      tdee: number;
      goal_source: string;
      calorie_adjustment: number;
      protein_g_per_kg: number;
      daily_calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
    };

export interface NutritionDay {
  id: string;
  user: string;
  date: string;
  water_consumed_ml: number;
  notes: string;
  meals: MealEntry[];
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
}

export interface NutritionPlanInfo {
  mode: JourneyMode | 'MAINTAIN';
  mode_label: string;
  target_type: 'MAX' | 'MIN' | 'TARGET';
  program_name?: string | null;
}

export interface MacroSummaryBand {
  consumed: number;
  target: number;
  remaining: number;
  excess: number;
  percentage: number;
  is_exceeded: boolean;
}

export interface MacroSummaryMacroBand extends MacroSummaryBand {
  calories: number;
  pct_of_calories: number;
}

export interface MacroSummaryHydration {
  consumed_ml: number;
  target_ml: number;
  consumed_l: number;
  target_l: number;
  remaining_ml: number;
  remaining_l: number;
  percentage: number;
}

export interface MacroSummary {
  calories: MacroSummaryBand;
  protein: MacroSummaryMacroBand;
  carbs: MacroSummaryMacroBand;
  fat: MacroSummaryMacroBand;
  hydration: MacroSummaryHydration;
  calorie_budget_intact: boolean;
}

export interface MacroBreakdown {
  total_calories: number;
  protein_g: number;
  protein_pct: number;
  protein_kcal: number;
  carbs_g: number;
  carbs_pct: number;
  carbs_kcal: number;
  fat_g: number;
  fat_pct: number;
  fat_kcal: number;
}

export type TargetDerivation =
  | {
      available: true;
      inputs: {
        weight_kg: number;
        weight_source: string;
        height_cm: number;
        age_years: number;
        sex: string;
        activity_level: string;
      };
      bmr: number;
      activity_factor: number;
      tdee: number;
      goal_source: string;
      calorie_adjustment: number;
      protein_g_per_kg: number;
      daily_calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
    }
  | {
      available: false;
      missing: string[];
    };

export interface NutritionDayResponse {
  day: NutritionDay;
  targets: MacroTarget;
  yesterday_meals?: MealEntry[];
  plan?: NutritionPlanInfo;
  macro_summary?: MacroSummary;
  macro_breakdown?: MacroBreakdown;
  target_derivation?: TargetDerivation;
}

export interface NutritionHistoryDay {
  date: string;
  program_day_number?: number | null;
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
  water_consumed_ml: number;
  meal_count: number;
  meals: {
    id: string;
    name: string;
    meal_type: MealEntry['meal_type'];
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    servings: number;
  }[];
  has_logged: boolean;
  target_calories: number;
  target_protein: number;
  target_carbs: number;
  target_fat: number;
  target_water: number;
  target_type?: 'MAX' | 'MIN' | 'TARGET';
  mode?: JourneyMode | 'MAINTAIN';
}

export interface WeeklyNutritionDayItem {
  date: string;
  weekday: string;
  day_number: number;
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
  water_consumed_ml: number;
  has_logged: boolean;
  is_today: boolean;
  is_future: boolean;
  target_calories: number;
}

export interface WeeklyNutritionSummary {
  week_start: string;
  week_end: string;
  label: string;
  logged_count: number;
  total_days: number;
  avg_calories: number;
  avg_protein: number;
  avg_carbs: number;
  avg_fat: number;
  avg_water_ml: number;
  target_calories: number;
  target_protein: number;
  target_carbs: number;
  target_fat: number;
  target_water: number;
  net_calorie_diff: number;
  calorie_adherence_pct: number;
  protein_adherence_pct: number;
  adherence_rate_pct: number;
  copilot_insight: string;
  days: WeeklyNutritionDayItem[];
}

export interface NutritionHistoryResponse {
  history: NutritionHistoryDay[];
  weeks?: WeeklyNutritionSummary[];
  targets: MacroTarget;
  program?: {
    start_date?: string | null;
    duration_days: number;
    name: string;
    mode?: JourneyMode | string;
    target_type?: 'MAX' | 'MIN' | 'TARGET';
  } | null;
  plan?: NutritionPlanInfo;
}

export interface CalorieBurnHistoryDay {
  date: string;
  calories_burned: number;
  session_count: number;
  duration_seconds: number;
  has_workout: boolean;
}

/** GET /workouts/calorie-history/?days=N */
export interface CalorieBurnHistoryResponse {
  history: CalorieBurnHistoryDay[];
}

export interface MacroTarget {
  id: string;
  user?: string;
  daily_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  water_ml: number;
  daily_steps: number;
  sleep_hours: number;
  /** null = follow the active plan */
  weekly_workouts: number | null;
  /** null = follow the active plan's cardio phase */
  weekly_cardio_minutes: number | null;
  weekly_calories_burned?: number | null;
  /** Estimated calories burned across the day's logged workout sessions. */
  exercise_calories: number;
}

export type TargetField =
  | 'daily_calories' | 'protein_g' | 'carbs_g' | 'fat_g' | 'water_ml'
  | 'daily_steps' | 'sleep_hours' | 'weekly_workouts' | 'weekly_cardio_minutes'
  | 'weekly_calories_burned';

/** GET/PUT /nutrition/macro-targets/ */
export interface TargetsPayload extends MacroTarget {
  effective: { weekly_workouts: number; weekly_cardio_minutes: number; weekly_calories_burned: number };
  suggested: Partial<Record<TargetField, number>>;
  limits: Record<TargetField, [number, number]>;
  warnings: { field: TargetField; message: string }[];
  adjustments: string[];
}

export interface WeightEntry {
  id: string;
  date: string;
  weight_kg: number;
  body_fat_pct?: number | null;
  notes: string;
  created_at: string;
}

export interface BodyMeasurement {
  id: string;
  date: string;
  // Torso & Core
  neck_cm?: number | null;
  shoulders_cm?: number | null;
  chest_cm?: number | null;
  waist_cm?: number | null;
  hips_cm?: number | null;
  // Arms
  arms_cm?: number | null;
  biceps_left_cm?: number | null;
  biceps_right_cm?: number | null;
  forearms_cm?: number | null;
  // Legs
  thighs_cm?: number | null;
  thigh_left_cm?: number | null;
  thigh_right_cm?: number | null;
  calves_cm?: number | null;
  calf_left_cm?: number | null;
  calf_right_cm?: number | null;
  notes: string;
  created_at: string;
}

export interface PersonalRecord {
  id: string;
  exercise: string;
  exercise_name: string;
  primary_muscle: string;
  max_weight_kg: number;
  reps: number;
  estimated_one_rep_max: number;
  achieved_at: string;
  is_improved: boolean;
  improvement_count: number;
}

export interface PrTrendPoint {
  date: string;
  estimated_one_rep_max: number;
  weight_kg: number;
}

export interface ProgressPhoto {
  id: string;
  date: string;
  photo?: string | null;
  photo_url?: string;
  /** Resolved URL (file upload or external), computed by the serializer. */
  url: string | null;
  angle: 'FRONT' | 'BACK' | 'SIDE_LEFT' | 'SIDE_RIGHT' | 'CUSTOM';
  notes: string;
  is_private: boolean;
  weight_kg?: number | null;
  created_at: string;
}

export interface GymBranchData {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  manager_name: string;
  is_active: boolean;
  is_main: boolean;
  city: string;
  state: string;
  country: string;
  postal_code: string;
}

export interface FacilityItem {
  id: string;
  label: string;
  selected: boolean;
}

export interface FacilityGroup {
  category: string;
  items: FacilityItem[];
}

export interface GymFacilities {
  groups: FacilityGroup[];
  custom: string[];
}

export interface Gym {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  logo_url?: string | null;
  business_type: string;
  website: string;
  country: string;
  state: string;
  postal_code: string;
  facilities: GymFacilities;
  branches: GymBranchData[];
  equipment: { id: string; name: string; category: string; quantity: number }[];
  members_count: number;
  // Instant self-join (true, default) vs. owner-approved join requests (false).
  allow_open_join: boolean;
  created_at: string;
}

export type OpeningHoursDay = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

export interface GymOpeningHoursEntry {
  id: string;
  day: OpeningHoursDay;
  is_open: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface GymHolidayEntry {
  id: string;
  gym: string;
  date: string;
  label: string;
}

export interface GymDirectoryBranch {
  id: string;
  name: string;
  city: string;
  state: string;
  is_main: boolean;
}

export interface GymDirectoryEntry {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  city: string;
  state: string;
  country: string;
  logo_url?: string | null;
  business_type: string;
  members_count: number;
  allow_open_join: boolean;
  branches: GymDirectoryBranch[];
}

export interface GymInvitation {
  id: string;
  gym: string;
  gym_name: string;
  branch?: string | null;
  branch_name?: string | null;
  email: string;
  role: 'TRAINER' | 'MEMBER';
  token: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'REVOKED';
  expires_at: string;
  invited_by_name: string;
  created_at: string;
}

export interface GymJoinRequest {
  id: string;
  user: User;
  gym: string;
  gym_name: string;
  branch?: string | null;
  branch_name?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string;
  created_at: string;
}

export interface TrainerClientAssignment {
  id: string;
  trainer_membership: string;
  client_membership: string;
  trainer_name: string;
  client_name: string;
  client_email: string;
  client_id: string;
  is_active: boolean;
  start_date: string;
  notes: string;
}

export interface AuditLog {
  id: string;
  actor: string;
  actor_name: string;
  gym?: string | null;
  gym_name?: string | null;
  action: string;
  resource_type: string;
  resource_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface Notification {
  id: string;
  actor?: string | null;
  actor_name: string;
  gym?: string | null;
  gym_name?: string | null;
  verb: string;
  message: string;
  target_type: string;
  target_id: string;
  is_read: boolean;
  created_at: string;
}

export type DayStatus = 'COMPLETED' | 'REST' | 'SKIPPED' | 'UPCOMING';

export interface CalendarDayInfo {
  date: string;
  status: DayStatus;
  has_workout: boolean;
  sessions_count: number;
  workout_title?: string | null;
  duration_min: number;
  volume_kg: number;
  exercises_count: number;
  session_id?: string | null;
  notes?: string;
  steps?: number | null;
  sleep_hours?: number | null;
  program_day?: {
    day_number: number;
    label: string;
    routine_id?: string | null;
    routine_name?: string;
    status: string;
    is_optional: boolean;
  } | null;
}

export interface WeeklyReviewRow {
  week: string;
  week_index: number;
  date_range: string;
  avg_weight: number | null;
  weight_change: number | null;
  avg_calories: number | null;
  avg_protein: number | null;
  calorie_target: number;
  protein_target: number;
  steps_target: number;
  sleep_target: number;
  avg_steps: number | null;
  avg_sleep: number | null;
  cardio_minutes: number;
  workout_pct: number;
  workouts_completed: number;
  workouts_target: number;
  week_start: string;
  week_end: string;
  waist: number | null;
  waist_change: number | null;
  strength_trend: string;
  energy_notes: string;
  action_recommendation: string;
  rule_triggered: string;
  personal_note: string | null;
  is_current: boolean;
}

export interface DashboardStats {
  streak_days: number;
  account_age_days: number;
  workouts_this_week: number;
  workouts_this_month: number;
  weekly_workouts_target?: number;
  total_volume_kg_week: number;
  nutrition: {
    calories_consumed: number;
    calories_target: number;
    protein_consumed: number;
    protein_target: number;
    carbs_consumed: number;
    carbs_target: number;
    fat_consumed: number;
    fat_target: number;
    water_consumed_ml: number;
    water_target_ml: number;
  };
  activity_heatmap: Record<string, number>;
  calendar_days?: Record<string, CalendarDayInfo>;
  pending_assigned_workout?: {
    id: string;
    routine_name: string;
    routine_id: string;
    trainer_name: string;
    scheduled_date: string;
  } | null;
  recent_prs: {
    exercise: string;
    max_weight_kg: number;
    reps: number;
    estimated_1rm: number;
    achieved_at: string;
  }[];
  journey?: {
    mode?: JourneyMode;
    mode_label?: string;
    start_date?: string | null;
    copilot_insight?: string;
    current_weight?: number | null;
    starting_weight?: number | null;
    target_weight?: number | null;
    weight_change?: number | null;
    seven_day_average?: number | null;
    weekly_weight_change?: number | null;
    current_waist?: number | null;
    starting_waist?: number | null;
    target_waist?: number | null;
    waist_change?: number | null;
    cardio_minutes?: number;
    cardio_target?: number;
    weekly_workouts_target?: number;
    program_day?: number | null;
    program_length?: number;
    program_completion_percent?: number;
    plan_state?: PlanState;
  };
  daily_log?: {
    steps?: number;
    sleep_hours?: number;
    sleep_quality?: number | null;
    energy_level?: number | null;
    recovery_notes?: string;
    weight_kg?: number | null;
  };
  weekly_review?: WeeklyReviewRow[];
  weekly_health?: WeeklyHealth;
  journey_pacing?: JourneyPacingData;
  adherence?: DashboardAdherence;
  trends?: {
    weight: { date: string; label: string; weight_kg: number; waist_cm: number | null }[];
    volume: JourneyVolumeTrendPoint[];
    nutrition: { date: string; label: string; calories: number; calories_target: number; protein: number; protein_target: number }[];
    calories_burned: { date: string; label: string; calories_burned: number }[];
  };
}

export interface PlanState {
  start_date: string;
  original_end_date: string;
  effective_end_date: string;
  duration_days: number;
  effective_duration_days: number;
  elapsed_calendar_days: number;
  remaining_calendar_days: number;
  calendar_progress_percent: number;
  completed_workout_count: number;
  missed_workout_count: number;
  scheduled_workout_count: number;
  completed_workout_dates: string[];
  plan_status: 'ACTIVE' | 'COMPLETED';
  extension_status: 'NONE' | 'DECLINED' | 'ACCEPTED';
  extension_days: number;
  extension_eligible: boolean;
  near_completion: boolean;
}

export type WeeklyHealthStatus = 'good' | 'warn' | 'bad' | 'pending';

export interface WeeklyHealthMetric {
  key: 'workouts' | 'protein' | 'calories' | 'steps' | 'cardio' | 'sleep';
  label: string;
  actual: number | null;
  target: number | null;
  unit: string;
  status: WeeklyHealthStatus;
  status_label: string;
  focus: string;
}

/** Server-computed "this week" summary shared by the Dashboard and Review pages. */
export interface WeeklyHealth {
  window: {
    source: 'program' | 'calendar';
    label: string;
    start: string;
    end: string;
    days_elapsed: number;
    days_in_week: number;
  };
  metrics: WeeklyHealthMetric[];
  focus: string;
}

export interface AdherenceMetricItem {
  label: string;
  actual: number;
  target: number;
  percent: number;
  unit?: string;
  status?: string;
  is_program?: boolean;
  message?: string;
  actual_cups?: number;
  target_cups?: number;
}

export interface DashboardAdherence {
  workout: AdherenceMetricItem;
  weekly_workouts: AdherenceMetricItem;
  calories: AdherenceMetricItem;
  protein: AdherenceMetricItem;
  water: AdherenceMetricItem;
  cardio: AdherenceMetricItem;
  calories_burned?: AdherenceMetricItem;
  steps?: AdherenceMetricItem;
  sleep?: AdherenceMetricItem;
}


export type JourneyMode = 'CUT' | 'BULK' | 'FOCUS' | 'RECOMP' | 'HABIT';
export type PacingStatus = 'ON_TRACK' | 'PACING_ALERT' | 'OFF_TRACK' | 'NO_PROGRAM';

export interface TrajectoryPoint {
  day: number;
  date: string;
  label: string;
  target_weight: number;
  actual_weight?: number | null;
}

export interface JourneyPacingData {
  has_program: boolean;
  program_id?: string;
  program_name?: string;
  mode: JourneyMode;
  mode_label: string;
  pacing_status: PacingStatus;
  pacing_score: number;
  current_day: number;
  duration_days: number;
  start_date?: string;
  is_calibrating: boolean;
  copilot_insight: string;
  starting_waist?: number | null;
  current_waist?: number | null;
  target_waist?: number | null;
  target_weight?: number | null;
  expected_weight_change?: number | null;
  weekly_workouts_target?: number;
  velocity?: {
    status: string;
    score: number;
    message: string;
    rolling_7_avg: number;
    target_today: number;
    start_weight: number;
    target_weight?: number;
    expected_final_weight: number;
    actual_weekly_rate?: number | null;
    target_weekly_rate?: number | null;
  } | null;
  adherence?: {
    status: string;
    score: number;
    message: string;
    completed_sessions: number;
    scheduled_sessions: number;
    adherence_pct: number;
  } | null;
  strength?: {
    status: string;
    score: number;
    message: string;
    tracked_lifts: Array<{
      exercise: string;
      max_weight_kg: number;
      reps: number;
      estimated_1rm: number;
      achieved_at: string;
      summary?: string;
    }>;
  } | null;
  recovery?: {
    status: string;
    score: number;
    message: string;
    avg_sleep_hours?: number | null;
    target_sleep_hours?: number;
    avg_daily_steps?: number | null;
    target_daily_steps?: number;
    avg_energy?: number | null;
    fatigue_debt_detected?: boolean;
  } | null;
  trajectory_curve: TrajectoryPoint[];
}

// --- Guided plan builder (blueprints, preview & create) ---

export type PlanDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export interface BlueprintWorkoutExercise {
  exercise_name: string;
  sets: number;
  reps: string;
  rpe: number | null;
  rest_seconds: number;
  progression_rule: string;
  is_cardio?: boolean;
}

export interface BlueprintMealSlot {
  sample_foods: string[];
  protein_g: number;
  kcal: number;
  fat_g: number;
  swap_options: string[];
}

export interface PlanPhase {
  name: string;
  start_day: number;
  end_day: number;
  /** One-sentence plain-language description of this phase (spec v1.6 section 6.5). */
  description: string;
}

// --- Plan engine (spec v1.6 section 3/4/5) -----------------------------------
// Mirrors workouts.plan_engine.domain.Message / PlanTargets, as actually
// serialized onto a roadmap response's `engine` key by
// plans/services/engine_adapter.py `engine_metadata_for_storage` -- NOT the
// full `serialize_plan_targets()` shape (several PlanTargets fields,
// notably `weekly_change_pct_bodyweight`, `requested_weekly_change_pct`,
// `days_needed`, `bmr`, `tdee`, `calorie_delta`, `override_source`,
// `suggested_calories`/`suggested_macros`, are NOT forwarded by the current
// `plans/` HTTP layer -- see the implementation report). Only read fields
// that are actually present below; do not assume the full engine shape.
export type MessageSeverity = 'block' | 'warn' | 'info';

export interface PlanMessage {
  code: string;
  severity: MessageSeverity;
  params: Record<string, string | number | boolean | null>;
}

export type PlanPrecision = 'calorie_projected' | 'directional' | 'maintenance';
export type PlanPaceStatus = 'gentle' | 'typical' | 'aggressive' | 'not_applicable';
export type PlanExperience = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export type PlanEquipmentLevel = 'full_gym' | 'home_basic' | 'minimal';
export type RecompDirection = 'lean_out' | 'maintain' | 'lean_gain';

/** The subset of PlanTargets actually forwarded onto `PlanRoadmap.engine`. */
export interface PlanEngineMeta {
  engine_version: string;
  can_start: boolean;
  activity_factor: number;
  precision: PlanPrecision;
  predicted_weekly_change_kg: number | null;
  pace_status: PlanPaceStatus;
  calories_clamped: boolean;
  target_calories: number | null;
  target_protein_g: number | null;
  target_fat_g: number | null;
  target_carbs_g: number | null;
  messages: PlanMessage[];
}

export interface PlanVolumeInfo {
  experience: string;
  weekly_sets_by_muscle_group: Record<string, number>;
  messages: PlanMessage[];
}

export interface SupportedCombination {
  days_per_week: number;
  split_slug: string;
  equipment_level: PlanEquipmentLevel;
}

/** Spec v1.6 V-21 NO_SUPPORTED_SPLIT -- preview returns this with HTTP 200
 * and `can_start: false`; create returns the same `code`/`detail`/
 * `supported_combinations` fields (no `can_start`) with HTTP 422. */
export interface NoSupportedSplitPayload {
  code: 'NO_SUPPORTED_SPLIT';
  detail: string;
  supported_combinations: SupportedCombination[];
}

export interface NoSupportedSplitResult extends NoSupportedSplitPayload {
  can_start: false;
}

export function isNoSupportedSplitResult(
  result: PlanRoadmap | NoSupportedSplitResult
): result is NoSupportedSplitResult {
  return (result as NoSupportedSplitResult)?.code === 'NO_SUPPORTED_SPLIT';
}

export interface Blueprint {
  id: string;
  slug: string;
  name: string;
  mode: JourneyMode;
  description: string;
  difficulty: PlanDifficulty;
  default_duration_days: number;
  default_days_per_week: number;
  /** Signed kg/week pacing, e.g. -0.5 for a cut. */
  pacing_kg_per_week: number;
  phases: PlanPhase[];
  /** Keyed "day_1".."day_7". */
  workout_templates: Record<string, BlueprintWorkoutExercise[]>;
  /** Keyed breakfast/lunch/snack/dinner. */
  meal_templates: Record<string, BlueprintMealSlot>;
  /** Slug of the TrainingSplit this blueprint pairs with by default, if any. */
  default_training_split_slug: string | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

/**
 * How weekly training volume is organized across days (bro split, push/pull/legs,
 * upper/lower, full body, ...) - independent of a Blueprint's mode. Paired with a
 * Blueprint via split_slug on preview/create to swap its workout content in.
 */
export interface TrainingSplit {
  id: string;
  slug: string;
  name: string;
  description: string;
  days_per_week: number;
  /** Keyed "day_1".."day_7". */
  workout_templates: Record<string, BlueprintWorkoutExercise[]>;
  is_active: boolean;
  display_order: number;
  experience_levels: PlanExperience[];
  compatible_goals: JourneyMode[];
  rest_days: number[];
  muscle_groups: string[];
  equipment_requirements: PlanEquipmentLevel[];
  estimated_session_minutes: number;
  weekly_volume: Record<string, unknown>;
  progression_strategy: string;
  recovery_rules: string[];
  approval_status: 'DRAFT' | 'APPROVED' | 'INACTIVE';
  catalog_version: string;
}

export interface PlanPreviewPayload {
  blueprint_slug?: string;
  mode?: JourneyMode;
  /** Optional TrainingSplit slug (e.g. "push-pull-legs") to override the blueprint's own workout_templates. */
  split_slug?: string;
  duration_days: number;
  days_per_week: number;
  weekdays?: number[];
  current_weight_kg: number;
  goal_weight_kg?: number;
  height_cm: number;
  age: number;
  sex: 'MALE' | 'FEMALE';
  /** Spec v1.6 section 6.2/6.7 -- gates split selection via SPLIT_APPROVAL (V-21).
   * Optional; backend defaults to 'full_gym' when omitted. */
  equipment_level?: PlanEquipmentLevel;
  /** Spec v1.6 section 6.2/6.4 -- only consulted for the schedule/volume check
   * (plans/services/plan_generator.py), NOT forwarded into the calorie/macro/
   * pace engine itself (see plans/services/engine_adapter.py's fixed
   * _DEFAULT_EXPERIENCE/_DEFAULT_EQUIPMENT -- a confirmed gap, not a client
   * assumption; see the implementation report). Optional; backend defaults
   * to 'INTERMEDIATE' when omitted. */
  experience?: PlanExperience;
  start_date?: string;
}

export interface CreatePlanPayload extends PlanPreviewPayload {
  name?: string;
}

/** @deprecated Carries literal "safe"/"unrealistic" wording from the legacy
 * pre-engine `plan_generator._assess_feasibility` heuristic (status/message
 * on `PlanRoadmap.feasibility`). Copy rule (spec section 9): never render
 * the word "safe" in plan-builder UI -- use `PlanRoadmap.engine.pace_status`
 * and `engine.messages` instead, never this field. Kept only so the type
 * matches the real API response. */
export type FeasibilityStatus = 'safe' | 'aggressive' | 'unrealistic';

export interface PlanMacroTargets {
  daily_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface PlanDayRoadmap {
  day_number: number;
  /** ISO date (YYYY-MM-DD), spec v1.6 section 6.6 real weekdays/dates. */
  date: string;
  /** 3-letter abbreviation, e.g. "Mon". */
  weekday: string;
  /** e.g. "Mon 13 Oct: Foundation" / "Mon 13 Oct: Rest Day". */
  label: string;
  phase: string;
  is_rest: boolean;
  workout: BlueprintWorkoutExercise[] | null;
  targets: PlanMacroTargets;
  expected_weight_kg: number;
}

export interface PlanRoadmap {
  summary: {
    duration_days: number;
    workouts_per_week: number;
    start_date: string;
    start_weight_kg: number;
    goal_weight_kg: number | null;
    daily_calories: number;
    weekly_rate_kg: number;
    /** Slug of the TrainingSplit actually used for workout content, or null if the blueprint's own fallback was used. */
    training_split: string | null;
  };
  /** @deprecated see FeasibilityStatus -- do not render status or message. */
  feasibility: {
    status: FeasibilityStatus;
    message: string;
  };
  phases: PlanPhase[];
  days: PlanDayRoadmap[];
  meal_template: Record<string, BlueprintMealSlot>;
  targets: {
    training_day: PlanMacroTargets;
    rest_day: PlanMacroTargets;
  };
  /** @deprecated plain-string warnings built from the legacy feasibility
   * heuristic and a fixed template dict that itself uses "safe" wording --
   * use `engine.messages` (structured code/severity/params) instead. */
  warnings: string[];
  volume: PlanVolumeInfo;
  engine: PlanEngineMeta;
}

export type PlanPreviewResult = PlanRoadmap | NoSupportedSplitResult;

export interface CreatePlanResponse {
  message: string;
  program: {
    id: string;
    name: string;
    mode: JourneyMode;
    mode_label: string;
    start_date: string;
    duration_days: number;
    current_day: number;
    start_weight_kg: number;
    target_weight_kg: number | null;
    target_weekly_rate_kg: number;
  };
  roadmap: PlanRoadmap;
}

export interface DailyLog {
  id: string;
  user: string;
  date: string;
  steps?: number | null;
  sleep_hours?: number | null;
  sleep_quality?: number | null;
  energy_level?: number | null;
  recovery_notes?: string;
  created_at: string;
  updated_at: string;
}


export interface JourneyHistoryEntry {
  id: string;
  name: string;
  mode: JourneyMode;
  mode_label: string;
  start_date: string;
  duration_days: number;
  current_day: number;
  completed_days: number;
  active: boolean;
  archived_at?: string | null;
  start_weight_kg?: number | null;
  target_weight_kg?: number | null;
}

export interface JourneyDayCompletedSession {
  id: string;
  title: string;
  started_at: string;
  completed_at?: string | null;
  duration_seconds: number;
  overall_rpe?: number | null;
  notes: string;
  exercises: WorkoutExercise[];
  total_volume_kg: number;
}

export interface JourneyDay {
  id: string;
  day_number: number;
  calendar_date?: string | null;
  label: string;
  is_optional: boolean;
  status: 'UPCOMING' | 'COMPLETED' | 'MISSED' | 'REST' | 'SKIPPED';
  routine: string;
  routine_details?: Routine;
  completed_session?: JourneyDayCompletedSession | null;
  workout_payload?: BlueprintWorkoutExercise[] | null;
  meal_payload?: Record<string, BlueprintMealSlot> | null;
  macro_targets?: PlanMacroTargets | null;
  expected_weight_kg?: number | null;
}

export interface JourneyWeightLogEntry {
  date: string;
  weight_kg: number;
  body_fat_pct?: number | null;
  notes: string;
}

export interface JourneyCardioLogEntry {
  id: string;
  date: string;
  modality: string;
  duration_minutes: number;
  intensity: string;
  heart_rate?: number | null;
  target_zone: string;
  completed: boolean;
}

export type CardioModality = 'TREADMILL' | 'CYCLING' | 'CROSS_TRAINER' | 'ELLIPTICAL' | 'ROWING' | 'OTHER';

/** A logged time-based session (treadmill, cycling, etc.) — backend model CardioEntry. */
export type CardioEntry = JourneyCardioLogEntry;

export type CardioEntryPayload = Omit<CardioEntry, 'id'>;

export interface JourneyDetailProgram {
  id: string;
  name: string;
  mode: JourneyMode;
  mode_label: string;
  start_date: string;
  end_date: string;
  duration_days: number;
  current_day: number;
  /** Calendar days since start_date (inclusive), clamped to the plan's end date. */
  elapsed_calendar_days: number;
  /** Calendar days remaining until end_date, clamped to 0. */
  remaining_calendar_days: number;
  /** Count of prescribed (non-rest) workout days in the plan — the correct denominator for "X / Y sessions". */
  scheduled_workout_count: number;
  active: boolean;
  archived_at?: string | null;
  start_weight_kg?: number | null;
  target_weight_kg?: number | null;
  target_weekly_rate_kg?: number | null;
  target_cardio_minutes_early: number;
  target_cardio_minutes_later: number;
  focus_exercise_name?: string | null;
  target_focus_1rm?: number | null;
  completed_days: number;
  missed_days: number;
}

export interface JourneyMeasurementEntry {
  date: string;
  neck_cm?: number | null;
  shoulders_cm?: number | null;
  chest_cm?: number | null;
  waist_cm?: number | null;
  hips_cm?: number | null;
  arms_cm?: number | null;
  biceps_left_cm?: number | null;
  biceps_right_cm?: number | null;
  forearms_cm?: number | null;
  thighs_cm?: number | null;
  thigh_left_cm?: number | null;
  thigh_right_cm?: number | null;
  calves_cm?: number | null;
  calf_left_cm?: number | null;
  calf_right_cm?: number | null;
}

export interface JourneyPersonalRecordEntry {
  exercise: string;
  primary_muscle?: string | null;
  max_weight_kg: number;
  reps: number;
  estimated_one_rep_max: number;
  achieved_at: string;
}

export interface JourneyVolumeTrendPoint {
  date: string;
  label: string;
  title: string;
  volume_kg: number;
  duration_min: number;
}

export interface JourneyMuscleBreakdownEntry {
  muscle: string;
  sets: number;
}

export interface JourneyBestSession {
  title: string;
  date: string;
  volume_kg: number;
}

export interface JourneySummary {
  total_workouts: number;
  total_volume_kg: number;
  total_sets: number;
  total_training_minutes: number;
  avg_session_rpe?: number | null;
  best_session?: JourneyBestSession | null;
  muscle_breakdown: JourneyMuscleBreakdownEntry[];
  start_weight_kg?: number | null;
  current_weight_kg?: number | null;
  weight_change_kg?: number | null;
  start_waist_cm?: number | null;
  current_waist_cm?: number | null;
  waist_change_cm?: number | null;
  fat_burned_kg?: number | null;
  consistency_pct?: number | null;
  completion_rate_pct?: number | null;
  total_cardio_minutes: number;
  total_cardio_sessions: number;
  nutrition_status?: any;
  weekly_frequency?: any[];
  exercise_stats?: any[];
}

export interface JourneyNutritionSummary {
  days_logged: number;
  days_in_range: number;
  avg_calories: number;
  calories_target: number;
  avg_protein_g: number;
  protein_target_g: number;
}

export interface JourneyDetail {
  program: JourneyDetailProgram;
  pacing: JourneyPacingData;
  summary: JourneySummary;
  personal_records: JourneyPersonalRecordEntry[];
  volume_trend: JourneyVolumeTrendPoint[];
  days: JourneyDay[];
  weight_log: JourneyWeightLogEntry[];
  measurements_log: JourneyMeasurementEntry[];
  cardio_log: JourneyCardioLogEntry[];
  nutrition_summary?: JourneyNutritionSummary | null;
}

export interface StartJourneyPayload {
  mode: JourneyMode;
  duration_days: number;
  start_weight_kg?: number | null;
  target_weight_kg?: number | null;
  name?: string;
  blueprint?: string;
  focus_exercise_id?: string | null;
  target_focus_1rm?: number | null;
}


export interface RoutineExerciseSwap {
  id: string;
  exercise: string;
  exercise_name: string;
  primary_muscle: string;
}

export interface MacroSummaryItem {
  consumed: number;
  target: number;
  remaining?: number;
  excess?: number;
  percentage?: number;
  is_exceeded?: boolean;
  calories?: number;
  pct_of_calories?: number;
}

export interface MacroSummaryCalculated {
  calories: MacroSummaryItem;
  protein: MacroSummaryItem;
  carbs: MacroSummaryItem;
  fat: MacroSummaryItem;
  hydration?: {
    consumed_ml: number;
    target_ml: number;
    consumed_l: number;
    target_l: number;
    remaining_ml: number;
    remaining_l: number;
    percentage: number;
  };
  calorie_budget_intact?: boolean;
}

export interface BlueprintPhase {
  name: string;
  start_day: number;
  end_day: number;
}

export interface PlanRequest {
  blueprint_slug?: string;
  mode?: JourneyMode;
  duration_days: number;
  days_per_week: number;
  weekdays?: number[];
  current_weight_kg: number;
  goal_weight_kg?: number;
  height_cm: number;
  age: number;
  sex: 'MALE' | 'FEMALE';
  split_slug?: string;
  equipment_level?: 'full_gym' | 'home_basic' | 'minimal';
  experience?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  activity_level?: string;
  name?: string;
}

export interface PlanDayTargets {
  daily_calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface PlanFeasibility {
  status: 'safe' | 'aggressive' | 'unrealistic';
  message: string;
}

// ============================================================================
// WORKOUT PLAN & PROGRAM MODELS
// ============================================================================

export interface ProgramDay {
  id: string;
  day_number: number;
  calendar_date?: string | null;
  label: string;
  is_optional: boolean;
  status: 'UPCOMING' | 'COMPLETED' | 'MISSED' | 'REST' | 'SKIPPED';
  routine?: string | null;
  routine_details?: Routine | null;
  completed_session_id?: string | null;
  completed_session_title?: string | null;
  completed_exercise_count?: number;
  completed_duration_seconds?: number | null;
  completed_volume_kg?: number | null;
  completed_session?: WorkoutSession | null;
  workout_payload?: BlueprintWorkoutExercise[] | null;
  meal_payload?: Record<string, BlueprintMealSlot> | null;
  macro_targets?: PlanMacroTargets | null;
  expected_weight_kg?: number | null;
}

export interface WorkoutPlanProgram {
  id: string;
  name: string;
  mode?: JourneyMode;
  mode_label?: string;
  start_date: string;
  original_end_date?: string | null;
  effective_end_date?: string | null;
  current_day: number;
  duration_days: number;
  start_weight_kg?: number | null;
  target_weight_kg?: number | null;
  target_weekly_rate_kg?: number | null;
  target_cardio_minutes_early?: number;
  target_cardio_minutes_later?: number;
  /** Which weekdays (1=Mon..7=Sun) are currently configured as training days
   * going forward; everything else is a rest day. */
  weekdays?: number[];
}

export interface UpdatePlanWeekdaysResponse {
  updated_days: number;
  weekdays: number[];
}

export interface WorkoutPlanResponse {
  program: WorkoutPlanProgram | null;
  plan_state?: PlanState;
  days: ProgramDay[];
}

export type WorkoutPlan = WorkoutPlanResponse;

export interface WorkoutDayView {
  id: string;
  day_number: number;
  calendar_date: string;
  label: string;
  status: ProgramDay['status'];
  is_optional: boolean;
  routine?: string | null;
  routine_details?: ProgramDay['routine_details'];
  completed_session_id?: string | null;
  completed_session_title?: string | null;
}

export interface LastPerformance {
  date: string;
  sets: { set_type: WorkoutSet['set_type']; weight_kg: number; reps: number }[];
}

export interface RecentExercise {
  id: string;
  name: string;
  primary_muscle_name: string;
  primary_muscle_slug: string;
  last_date: string;
}

// ============================================================================
// WORKOUT SESSION LOGGING PAYLOADS
// ============================================================================

export interface WorkoutSetPayload {
  set_number: number;
  set_type: 'WARMUP' | 'NORMAL' | 'DROP' | 'FAILURE';
  weight_kg: number;
  reps: number;
  rpe?: number | null;
  rir?: number | null;
  completed: boolean;
  duration_seconds?: number | null;
  distance_km?: number | null;
  calories?: number | null;
}

export interface WorkoutExercisePayload {
  exercise: string;
  order: number;
  rest_seconds?: number;
  notes?: string;
  sets: WorkoutSetPayload[];
}

export interface WorkoutSessionPayload {
  title?: string;
  name?: string;
  routine?: string | null;
  started_at: string;
  completed_at?: string;
  duration_seconds?: number;
  duration_minutes?: number;
  notes?: string;
  overall_rpe?: number | null;
  rating?: number | null;
  idempotency_key?: string;
  program_day_id?: string | null;
  day_number?: number | null;
  exercises: WorkoutExercisePayload[];
}

// ============================================================================
// BODY MEASUREMENTS & TRACKING PAYLOADS
// ============================================================================

export interface MeasurementOverviewItem {
  key: string;
  label: string;
  category: string;
  target_type: 'reduction' | 'hypertrophy' | 'neutral';
  icon_type: string;
  current_cm: number | null;
  baseline_cm: number | null;
  diff_cm: number | null;
  diff_pct: number | null;
}

export interface MeasurementSymmetryItem {
  label: string;
  icon_type: string;
  left_cm: number;
  right_cm: number;
  diff_cm: number;
  is_balanced: boolean;
  left_ratio: number;
  right_ratio: number;
}

export interface MeasurementSummaryData {
  has_data: boolean;
  total_logs: number;
  kpis?: {
    waist_change?: {
      baseline_cm: number | null;
      current_cm: number | null;
      diff_cm: number | null;
      diff_pct: number | null;
      sparkline: number[];
    };
    shoulder_to_waist?: {
      ratio: number | null;
      target: number;
      progress_pct: number;
    };
    chest_to_waist?: {
      ratio: number | null;
      target: number;
      progress_pct: number;
    };
    measurements_logged?: {
      total: number;
      recent_pill: string | null;
    };
  };
  overview?: MeasurementOverviewItem[];
  symmetry?: MeasurementSymmetryItem[];
  baseline_date?: string;
  latest_date?: string;
  dates?: string[];
}

export interface CheckpointRow {
  key: string;
  site: string;
  target_type: 'reduction' | 'hypertrophy' | 'neutral';
  val_a_cm: number | null;
  val_b_cm: number | null;
  diff_cm: number | null;
  diff_pct: number | null;
}

export interface MeasurementCompareResponse {
  date_a: string;
  date_b: string;
  rows: CheckpointRow[];
}

// ============================================================================
// DASHBOARD & ANALYTICS TRENDS
// ============================================================================

export interface WeightTrendPoint {
  date: string;
  label: string;
  weight_kg: number;
  waist_cm?: number | null;
}

export interface VolumeTrendPoint {
  date: string;
  label: string;
  title?: string;
  volume_kg: number;
}

export interface NutritionTrendPoint {
  date: string;
  label: string;
  calories: number;
  calories_target: number;
  protein: number;
  protein_target: number;
}

export interface CaloriesBurnedTrendPoint {
  date: string;
  label: string;
  calories_burned: number;
}

export interface DashboardTrends {
  weight?: WeightTrendPoint[];
  volume?: VolumeTrendPoint[];
  nutrition?: NutritionTrendPoint[];
  calories_burned?: CaloriesBurnedTrendPoint[];
}
