import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { LimitedSetPool } from "../../../campaign/core/limitedPool";
import { useSetSymbol } from "../../../hooks/useSetSymbols";
import { useCardPicture } from "../collection/useCardPicture";
import type { EditionSummary } from "../../../campaign/persistence/limitedPools";
import styles from "./EditionCarousel.module.css";

/** The card that stands for an edition on the carousel: its first mythic, else its first rare, else its first card. */
export function showcaseCard(pool: LimitedSetPool | undefined): string | null {
  const prints = pool?.prints ?? [];
  const pick = prints.find((p) => p.rarity === "mythic") ?? prints.find((p) => p.rarity === "rare") ?? prints[0];
  return pick?.name ?? null;
}

/** Editions whose name or code contains what was typed (case and accents ignored); an empty search keeps them all. */
export function filterEditions(editions: readonly EditionSummary[], query: string): EditionSummary[] {
  const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const needle = fold(query.trim());
  if (!needle) return [...editions];
  return editions.filter((e) => fold(e.name).includes(needle) || fold(e.code).includes(needle));
}

/** True once the element has scrolled near the viewport (always true where IntersectionObserver does not exist). */
function useNearViewport<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && (setNear(true), observer.disconnect()),
      { rootMargin: "0px 400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near]);
  return { ref, near };
}

function SetSymbol({ code }: { code: string }) {
  const { src } = useSetSymbol(code);
  return src ? <img className={styles.symbolImage} src={src} alt="" aria-hidden="true" draggable={false} /> : <span className={styles.symbolFallback}>{code}</span>;
}

function ShowcasePicture({ name }: { name: string }) {
  const url = useCardPicture(name);
  return url ? <img src={url} alt="" loading="lazy" draggable={false} /> : <span className={styles.frame}>{name}</span>;
}

function EditionTile({ edition, card, selected, onPick }: { edition: EditionSummary; card: string | null; selected: boolean; onPick: () => void }) {
  const { ref, near } = useNearViewport<HTMLLIElement>();
  return (
    <li ref={ref} className={styles.slide}>
      <button type="button" className={styles.tile} data-selected={selected || undefined} aria-pressed={selected} aria-label={`${edition.name} (${edition.code})`} onClick={onPick}>
        <span className={styles.picture}>{near && card ? <ShowcasePicture name={card} /> : null}</span>
        <span className={styles.symbol}><SetSymbol code={edition.code} /></span>
        <span className={styles.caption}>{edition.code}</span>
      </button>
    </li>
  );
}

/** A strip of cards, one per edition with its set symbol, that scrolls sideways; a search box narrows it by name or code. */
export function EditionCarousel({
  editions, pools, selected, onSelect,
}: {
  editions: readonly EditionSummary[];
  pools: Record<string, LimitedSetPool>;
  selected: string;
  onSelect: (code: string) => void;
}) {
  const { t } = useTranslation("campaign");
  const [query, setQuery] = useState("");
  const track = useRef<HTMLUListElement>(null);
  const shown = useMemo(() => filterEditions(editions, query), [editions, query]);

  const scroll = (direction: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <section className={styles.carousel} aria-label={t("shop.editions.title")}>
      <input
        type="search"
        className={styles.search}
        value={query}
        placeholder={t("shop.editions.search")}
        aria-label={t("shop.editions.search")}
        onChange={(e) => setQuery(e.target.value)}
      />
      {shown.length === 0 ? (
        <p className={styles.empty}>{t("shop.editions.none")}</p>
      ) : (
        <div className={styles.viewport}>
          <button type="button" className={styles.arrow} onClick={() => scroll(-1)} aria-label={t("shop.editions.previous")}>‹</button>
          <ul ref={track} className={styles.track}>
            {shown.map((edition) => (
              <EditionTile
                key={edition.code}
                edition={edition}
                card={showcaseCard(pools[edition.code])}
                selected={edition.code === selected}
                onPick={() => onSelect(edition.code)}
              />
            ))}
          </ul>
          <button type="button" className={styles.arrow} onClick={() => scroll(1)} aria-label={t("shop.editions.next")}>›</button>
        </div>
      )}
    </section>
  );
}
