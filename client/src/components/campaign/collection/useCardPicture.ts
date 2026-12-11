import { useCardImage } from "../../../hooks/useCardImage";

/** The full picture of a card by its English name (the same Scryfall images the rest of the app uses), or null while it loads. */
export function useCardPicture(name: string): string | null {
  const { src } = useCardImage(name, { size: "normal" });
  return src ?? null;
}
