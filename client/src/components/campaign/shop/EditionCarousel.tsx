import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useSetSymbol } from "../../../hooks/useSetSymbols";
import "../home/campaignFonts";
import type { EditionSummary } from "../../../campaign/persistence/limitedPools";
import { filterEditions } from "./filterEditions";
import styles from "./EditionCarousel.module.css";

function SetSymbol({ code }: { code: string }) {
  const { src } = useSetSymbol(code);
  return src ? <img className={styles.symbolImage} src={src} alt="" aria-hidden="true" draggable={false} /> : <span className={styles.symbolFallback}>{code}</span>;
}

function EditionTile({
  edition, selected, flag, onPick,
}: {
  edition: EditionSummary;
  selected: boolean;
  flag: string | null;
  onPick: () => void;
}) {
  return (
    <li className={styles.slide}>
      <button
        type="button"
        className={styles.tile}
        data-selected={selected || undefined}
        data-flagged={flag !== null || undefined}
        aria-pressed={selected}
        aria-label={flag ? `${edition.name} (${edition.code}), ${flag}` : `${edition.name} (${edition.code})`}
        title={flag ?? undefined}
        onClick={onPick}
      >
        {flag !== null && <span className={styles.flag} aria-hidden="true">♻</span>}
        <span className={styles.logo}><SetSymbol code={edition.code} /></span>
        <span className={styles.name}>{edition.name}</span>
      </button>
    </li>
  );
}

/**
 * A strip of cards, one per edition with its logo and name, that scrolls sideways; a search box narrows it by name or code.
 * `flagged` optionally marks editions with a ♻ badge and a distinct border; `flagLabel` says what the mark means.
 */
export function EditionCarousel({
  editions, selected, onSelect, flagged, flagLabel,
}: {
  editions: readonly EditionSummary[];
  selected: string;
  onSelect: (code: string) => void;
  flagged?: ReadonlySet<string>;
  flagLabel?: string;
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
                selected={edition.code === selected}
                flag={flagged?.has(edition.code) ? (flagLabel ?? "") : null}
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
