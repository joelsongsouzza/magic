import type { EditionSummary } from "../../../campaign/persistence/limitedPools";

/** Editions whose name or code contains what was typed (case and accents ignored); an empty search keeps them all. */
export function filterEditions(editions: readonly EditionSummary[], query: string): EditionSummary[] {
  const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return [...editions];
  return editions.filter((e) => fold(e.name).includes(needle) || fold(e.code).includes(needle));
}
