import { ActivityLevel, UserProfile } from "../interfaces/types";

const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  moderate: 1.45,
  active: 1.7,
};

export function estimateDailyCalories(
  profile?: Partial<UserProfile> | null,
): number | null {
  if (!profile) return null;

  const { age, heightCm, weightKg } = profile;
  if (
    typeof age !== "number" ||
    typeof heightCm !== "number" ||
    typeof weightKg !== "number" ||
    !Number.isFinite(age) ||
    !Number.isFinite(heightCm) ||
    !Number.isFinite(weightKg) ||
    age <= 0 ||
    heightCm <= 0 ||
    weightKg <= 0
  ) {
    return null;
  }

  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age - 78;
  const activityFactor =
    ACTIVITY_FACTORS[profile.activityLevel ?? "moderate"] ?? 1.45;
  const goalAdjustment =
    profile.weightGoal === "lose"
      ? -350
      : profile.weightGoal === "gain"
        ? 300
        : 0;

  const rawCalories = bmr * activityFactor + goalAdjustment;
  const clamped = Math.min(3200, Math.max(1400, rawCalories));
  return Math.round(clamped);
}
