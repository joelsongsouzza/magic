import type { GameObject } from "../../adapter/types.ts";
import { useLayoutEffect, useRef, type ComponentProps } from "react";

import { usePortugueseCardContent } from "../../hooks/usePortugueseCardContent.ts";
import { useGameStore } from "../../stores/gameStore.ts";
import { computePTDisplay } from "../../viewmodel/cardProps.ts";
import { manaCostToShards } from "../../viewmodel/costLabel.ts";
import { CardFoilImage } from "../animation/cardVfx/CardFoilOverlay.tsx";
import { ManaSymbol } from "../mana/ManaSymbol.tsx";
import { RichLabel } from "../mana/RichLabel.tsx";

const MIN_TEXT_FIT = 0.4;
const FIT_STEPS = 8;

/**
 * Shrinks the rules-text box's font (via the `--fit` multiplier) until its
 * content stops overflowing, so long Oracle text is never clipped. Pure layout:
 * it reads only the rendered box and writes no game data.
 */
function useFitText<T extends HTMLElement>(deps: readonly unknown[]) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const overflows = () => el.scrollHeight > el.clientHeight + 1;
      el.style.setProperty("--fit", "1");
      if (!overflows()) return;
      let lo = MIN_TEXT_FIT;
      let hi = 1;
      el.style.setProperty("--fit", String(lo));
      for (let i = 0; i < FIT_STEPS; i++) {
        const mid = (lo + hi) / 2;
        el.style.setProperty("--fit", String(mid));
        if (overflows()) hi = mid;
        else lo = mid;
      }
      el.style.setProperty("--fit", String(lo));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/**
 * Single-line variant of `useFitText`: shrinks the font (via `--fit`) until the
 * text fits the available width, so a long name never wraps. Pure layout.
 */
function useFitLine<T extends HTMLElement>(deps: readonly unknown[]) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const overflows = () => el.scrollWidth > el.clientWidth + 1;
      el.style.setProperty("--fit", "1");
      if (!overflows()) return;
      let lo = MIN_TEXT_FIT;
      let hi = 1;
      for (let i = 0; i < FIT_STEPS; i++) {
        const mid = (lo + hi) / 2;
        el.style.setProperty("--fit", String(mid));
        if (overflows()) hi = mid;
        else lo = mid;
      }
      el.style.setProperty("--fit", String(lo));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

type FullCardArtFaceProps = ComponentProps<typeof CardFoilImage> & {
  cardName: string;
  objectId?: number | null;
  /** A closing preview may still belong to the previous game. */
  previewObject?: GameObject | null;
  otherFace?: boolean;
  showCost?: boolean;
  artCrop?: boolean;
};

/** Uses the caller's resolved art and visibility decision. */
export function FullCardArtFace({ artCrop, cardName, objectId, previewObject, otherFace, showCost, ...image }: FullCardArtFaceProps) {
  if (!artCrop) return <CardFoilImage {...image} />;
  return <ArtCropFace cardName={cardName} objectId={objectId} previewObject={previewObject} otherFace={otherFace} showCost={showCost} {...image} />;
}

function ArtCropFace({
  cardName,
  objectId,
  previewObject,
  otherFace,
  showCost = true,
  className,
  ...image
}: Omit<FullCardArtFaceProps, "artCrop">) {
  const liveObject = useGameStore((s) => objectId != null ? s.gameState?.objects[objectId] : undefined);
  const obj = previewObject ?? liveObject;
  const face = otherFace ? obj?.back_face : obj;
  const types = face?.card_types;
  const mainTypes = [...(types?.supertypes ?? []), ...(types?.core_types ?? [])].join(" ");
  const typeLine = types?.subtypes?.length ? `${mainTypes} — ${types.subtypes.join(" ")}` : mainTypes;
  const canonicalName = face?.name || cardName.split(" // ")[0];
  const portuguese = usePortugueseCardContent(
    canonicalName,
    typeLine,
    otherFace ? undefined : obj?.token_rules_text,
  );

  const textRef = useFitText<HTMLDivElement>([portuguese?.type_line, portuguese?.oracle_text]);
  const name = portuguese?.name ?? canonicalName;
  const nameRef = useFitLine<HTMLSpanElement>([name, showCost, face?.mana_cost]);
  const typeLineRef = useFitLine<HTMLDivElement>([portuguese?.type_line]);
  // Line separators from translated data may arrive as CR / U+2028 / U+2029, which CSS does not break on.
  const rulesText = portuguese?.oracle_text?.replace(/\r\n|\\n|[\r\u0085\u2028\u2029]/g, "\n");
  // Basic lands carry only their mana ability: show the symbol(s) large instead of text.
  const isBasicLand = face?.card_types?.supertypes?.includes("Basic") && face.card_types.core_types.includes("Land");
  // Translated printings of basic lands often carry just the bare color letter ("G") instead of "{T}: Add {G}", so accept both.
  const bracedSymbols = [...(rulesText ?? "").matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]).filter((shard) => shard !== "T");
  const bareSymbols = [...(rulesText ?? "").matchAll(/(?:^|\s)([WUBRGC])(?=\s|$)/g)].map((m) => m[1]);
  const landSymbols = isBasicLand ? (bracedSymbols.length > 0 ? bracedSymbols : bareSymbols) : [];
  const mana = face?.mana_cost ? manaCostToShards(face.mana_cost) : [];
  const pt = !otherFace && obj ? computePTDisplay(obj) : null;
  const power = pt?.power ?? face?.power;
  const toughness = pt?.toughness ?? face?.toughness;
  const statColor = pt?.powerColor === "green" || pt?.toughnessColor === "green"
    ? "text-emerald-300"
    : pt?.powerColor === "red" || pt?.toughnessColor === "red"
      ? "text-red-300"
      : "text-stone-100";

  return (
    <div
      data-full-card-art-face
      lang="pt-BR"
      className={`isolate @container overflow-hidden rounded-[6%] bg-black ring-1 ring-inset ring-white/20 ${className ?? ""}`}
      style={image.style}
      onPointerDown={image.onPointerDown}
    >
      <div className="relative aspect-[5/7] size-full">
        <CardFoilImage {...image} style={undefined} onPointerDown={undefined} alt={name} className="absolute inset-x-0 top-0 h-[60%] w-full object-cover" />
        {/* Soft top shade for the name, and a long multi-stop fade so the art melts into the black text area instead of ending in a hard edge. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.7)_0%,transparent_14%,transparent_38%,rgba(0,0,0,.2)_44%,rgba(0,0,0,.5)_50%,rgba(0,0,0,.78)_56%,rgba(0,0,0,.94)_61%,#000_66%)]" />
        {/* The image alt is the accessible name; the overlay repeats it visually, so it is hidden from assistive tech. */}
        <div aria-hidden className="absolute inset-x-[7%] top-[3.5%] flex h-[max(8px,7.6cqi)] items-center justify-between gap-1 font-serif text-stone-50 [text-shadow:0_1px_2px_black]">
          <span ref={nameRef} className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap py-[0.12em] text-[calc(max(7px,6.5cqi)*var(--fit,1))] leading-none font-bold ${!showCost && mana.length ? "max-w-[66%]" : ""}`} title={name}>{name}</span>
          {showCost && mana.length > 0 && (
            <span className="flex shrink-0 items-center gap-px leading-none">
              {mana.map((shard, index) => (
                <ManaSymbol key={index} shard={shard} size="xs" className="!block !size-[max(6px,7cqi)] rounded-full bg-stone-200" />
              ))}
            </span>
          )}
        </div>
        <div ref={textRef} aria-hidden className="pointer-events-none absolute inset-x-[8%] top-[57%] bottom-[13%] flex flex-col overflow-hidden font-serif text-stone-50 [text-shadow:0_1px_2px_black]">
          {portuguese?.type_line && <div ref={typeLineRef} className="shrink-0 overflow-hidden whitespace-nowrap text-[calc(max(7px,6.6cqi)*var(--fit,1))] leading-tight font-bold">{portuguese.type_line}</div>}
          {landSymbols.length > 0 ? (
            <div className="flex flex-1 items-center justify-center gap-[2cqi] pt-[10cqi]">
              {landSymbols.map((shard, index) => (
                <ManaSymbol key={index} shard={shard} size="lg" className="!size-[22cqi]" />
              ))}
            </div>
          ) : rulesText && <div className="mt-[3%] whitespace-pre-line text-[calc(max(7px,5.8cqi)*var(--fit,1))] leading-[1.08]"><RichLabel text={rulesText} className="[&_img]:!size-[1.15em]" /></div>}
        </div>
        {power != null && toughness != null && (
          <div aria-hidden className={`absolute right-[7%] bottom-[3%] font-serif text-[11cqi] leading-none font-bold [text-shadow:0_1px_3px_black] ${statColor}`}>
            {power}/{toughness}
          </div>
        )}
      </div>
    </div>
  );
}
