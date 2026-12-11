import { useCardPicture } from "../collection/useCardPicture";

/** The art of a card, cropped out of its picture (the top of the card); an empty frame while it loads or when there is no card. */
export function DeckCover({ name, className }: { name: string | null; className?: string }) {
  const url = useCardPicture(name ?? "");
  return (
    <span className={className} aria-hidden="true">
      {name && url ? <img src={url} alt="" draggable={false} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", transform: "scale(1.9) translateY(10%)" }} /> : null}
    </span>
  );
}
