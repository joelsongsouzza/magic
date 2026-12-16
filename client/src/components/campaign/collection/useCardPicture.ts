import type { ImageSize } from "../../../services/scryfall";
import { useCardImage, type SourcePrinting } from "../../../hooks/useCardImage";

/**
 * The full picture of a card by its English name (the same Scryfall images the rest of the app uses), or null while it loads.
 * `size` `art_crop` gives only the illustration. With `printing`, the picture is of that edition's print (the one the player owns) instead of any print of the name.
 */
export function useCardPicture(name: string, printing?: SourcePrinting, size: ImageSize = "normal"): string | null {
  const { src } = useCardImage(name, { size, sourcePrinting: printing });
  return src ?? null;
}
