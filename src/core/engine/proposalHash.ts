import {
  AICustomMealProposal,
  RecipeStep,
  SavedAIRecipe,
} from "../interfaces/types";

export function normalizeCanonicalText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^\s*(?:\d+[.)\-:]|[-•*])\s*/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSortedList(items: string[]): string[] {
  return items
    .map(normalizeCanonicalText)
    .filter((line) => line.length > 0)
    .sort();
}

function normalizeStep(step: RecipeStep): string {
  if (typeof step === "string") {
    return normalizeCanonicalText(step);
  }
  const title = normalizeCanonicalText(step.title ?? "");
  const subs = (step.substeps ?? [])
    .map(normalizeCanonicalText)
    .filter((line) => line.length > 0);
  return [title, ...subs].filter((part) => part.length > 0).join(" | ");
}

function normalizeOrderedSteps(items: RecipeStep[]): string[] {
  return items.map(normalizeStep).filter((line) => line.length > 0);
}

/**
 * Deterministic canonical signature combining bilingual titles, sorted normalized
 * ingredients, and normalized steps (stripping accents, punctuation, leading step
 * numbers, and extra whitespace).
 */
export function computeProposalHash(proposal: AICustomMealProposal): string {
  return JSON.stringify({
    tf: normalizeCanonicalText(proposal.title.fr),
    th: normalizeCanonicalText(proposal.title.ht),
    if: normalizeSortedList(proposal.ingredients.fr),
    ih: normalizeSortedList(proposal.ingredients.ht),
    sf: normalizeOrderedSteps(proposal.steps.fr),
    sh: normalizeOrderedSteps(proposal.steps.ht),
  });
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Checks BOTH exact content_hash AND single-language normalized title + sorted
 * ingredients + normalized steps so regenerating the exact same dish can never
 * insert a duplicate, while genuinely different ingredients or steps are saved.
 */
export function isDuplicateProposal(
  candidate: AICustomMealProposal,
  existing: SavedAIRecipe,
): boolean {
  const candidateHash = computeProposalHash(candidate);
  if (candidateHash === existing.contentHash) {
    return true;
  }

  const sameTitleFr =
    normalizeCanonicalText(candidate.title.fr) ===
    normalizeCanonicalText(existing.title.fr);
  const sameTitleHt =
    normalizeCanonicalText(candidate.title.ht) ===
    normalizeCanonicalText(existing.title.ht);

  if (!sameTitleFr && !sameTitleHt) {
    return false;
  }

  const sameIngredientsFr = arraysEqual(
    normalizeSortedList(candidate.ingredients.fr),
    normalizeSortedList(existing.ingredients.fr),
  );
  const sameIngredientsHt = arraysEqual(
    normalizeSortedList(candidate.ingredients.ht),
    normalizeSortedList(existing.ingredients.ht),
  );

  if (!sameIngredientsFr && !sameIngredientsHt) {
    return false;
  }

  const sameStepsFr = arraysEqual(
    normalizeOrderedSteps(candidate.steps.fr),
    normalizeOrderedSteps(existing.steps.fr),
  );
  const sameStepsHt = arraysEqual(
    normalizeOrderedSteps(candidate.steps.ht),
    normalizeOrderedSteps(existing.steps.ht),
  );

  return sameStepsFr || sameStepsHt;
}
