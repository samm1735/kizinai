import { Ingredient } from "../interfaces/types";

export function normalizeIngredientMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface CandidateTerm {
  ingredient: Ingredient;
  term: string;
  compactTerm: string;
  isCustom: boolean;
}

/**
 * Matches a free-form AI ingredient line (e.g. "2 tomates fraîches",
 * "1 kuyè pat tomat", "1 pakè djon djon") to the best matching built-in or
 * user-added custom Ingredient, preferring longest names/synonyms first.
 */
export function matchIngredientFromText(
  line: string,
  allIngredients: Ingredient[],
): Ingredient | undefined {
  const normLine = normalizeIngredientMatchText(line);
  if (!normLine) return undefined;

  const compactLine = normLine.replace(/\s+/g, "");
  const candidates: CandidateTerm[] = [];

  for (const ing of allIngredients) {
    const isCustom = ing.id.startsWith("custom_");
    const rawTerms = [ing.name.ht, ing.name.fr, ...(ing.synonyms ?? [])];
    const seenForIngredient = new Set<string>();

    for (const raw of rawTerms) {
      const term = normalizeIngredientMatchText(raw);
      if (term.length < 2 || seenForIngredient.has(term)) continue;
      seenForIngredient.add(term);

      candidates.push({
        ingredient: ing,
        term,
        compactTerm: term.replace(/\s+/g, ""),
        isCustom,
      });

      // Also index singular stem when term ends with 's' (e.g. "tomates" -> "tomate")
      if (term.length >= 4 && term.endsWith("s") && !term.endsWith("ss")) {
        const singular = term.slice(0, -1);
        if (!seenForIngredient.has(singular)) {
          seenForIngredient.add(singular);
          candidates.push({
            ingredient: ing,
            term: singular,
            compactTerm: singular.replace(/\s+/g, ""),
            isCustom,
          });
        }
      }
    }
  }

  // Longest term first (e.g. "pat tomat" before "tomat", "pwa wouj" before "pwa");
  // break exact length ties in favor of custom user-added ingredients.
  candidates.sort((a, b) => {
    if (b.term.length !== a.term.length) {
      return b.term.length - a.term.length;
    }
    return Number(b.isCustom) - Number(a.isCustom);
  });

  // Pass 1: clean word-boundary match (allows trailing plural 's' or 'x')
  for (const candidate of candidates) {
    const pattern = new RegExp(
      `(?:^|\\s)${escapeRegex(candidate.term)}[sx]?(?:\\s|$)`,
    );
    if (pattern.test(normLine)) {
      return candidate.ingredient;
    }
  }

  // Pass 2: fallback substring match for longer terms or spaced/fused variants (e.g. "djondjon")
  for (const candidate of candidates) {
    if (candidate.term.length >= 4) {
      if (
        normLine.includes(candidate.term) ||
        (candidate.compactTerm.length >= 5 &&
          compactLine.includes(candidate.compactTerm))
      ) {
        return candidate.ingredient;
      }
    }
  }

  return undefined;
}
