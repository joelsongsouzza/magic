import { useCardImage } from "../../../hooks/useCardImage";

/** The art crop of a card by its English name (the same Scryfall images the rest of the app uses), or null while it loads. */
export function useArt(name: string | null): string | null {
  const { src } = useCardImage(name ?? "", { size: "art_crop" });
  return name ? (src ?? null) : null;
}
