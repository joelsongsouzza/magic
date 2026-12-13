import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import type { CollectionRow } from "../../../campaign/core/collection";
import { rarityTier } from "../../../campaign/core/rarity";
import type { WildcardRarity } from "../../../campaign/core/types";
import { WildcardIcon } from "../home/WildcardIcon";
import styles from "./Collection.module.css";
import { useCardPicture } from "./useCardPicture";

/** The row's key is `SET:number`; the picture must be of exactly that edition's print, not any print sharing the name. */
function printingOf(key: string): { setCode: string; collectorNumber: string } {
  const [setCode = "", collectorNumber = ""] = key.split(":");
  return { setCode, collectorNumber };
}

/**
 * One card of the Collection: its picture (or a text frame while it loads), the copies owned and, dimmed, the cards still missing.
 * Clicking opens the card large, with "buy with Wildcard" under it.
 */
export function CollectionCard({
  row,
  wildcards,
  onBuy,
}: {
  row: CollectionRow;
  wildcards: Readonly<Record<WildcardRarity, number>>;
  onBuy: (row: CollectionRow) => Promise<boolean>;
}) {
  const { t } = useTranslation("campaign");
  const url = useCardPicture(row.name, printingOf(row.key));
  const [zoomed, setZoomed] = useState(false);
  const have = row.normal + row.foil;
  const tier = rarityTier(row.rarity);
  const held = wildcards[tier];

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setZoomed(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomed]);

  const picture = url ? (
    <img className={styles.image} src={url} alt={row.name} loading="lazy" draggable={false} />
  ) : (
    <div className={styles.frame} role="img" aria-label={row.name}>
      <span>{row.name}</span>
    </div>
  );

  return (
    <li className={`${styles.tile} ${have === 0 ? styles.tileMissing : ""}`} data-rarity={row.rarity} data-testid="collection-card">
      <button type="button" className={styles.picture} onClick={() => setZoomed(true)} aria-label={t("collection.zoom", { name: row.name })}>
        {picture}
        {have > 0 && (
          <span className={styles.badges}>
            {row.normal > 0 && <span className={styles.badge}>×{row.normal}</span>}
            {row.foil > 0 && <span className={styles.badgeFoil}>{t("collection.foilCount", { count: row.foil })}</span>}
          </span>
        )}
      </button>
      <div className={styles.tileName}>{row.name}</div>
      <div className={styles.tileMeta}>
        <span className={styles[`rarity_${row.rarity}`]}>{t(`rarity.${row.rarity}`)}</span>
        {have === 0 ? ` · ${t("collection.missing")}` : ""}
      </div>
      {zoomed && createPortal(
        <div className={styles.zoom} role="dialog" aria-modal="true" aria-label={row.name} onClick={() => setZoomed(false)}>
          <div className={styles.zoomBody} onClick={(event) => event.stopPropagation()}>
            <div className={styles.zoomPicture}>{picture}</div>
            <div className={styles.redeem}>
              <strong>{row.name}</strong>
              <button
                type="button"
                className={styles.redeemButton}
                disabled={held < 1}
                onClick={() => void onBuy(row)}
              >
                <WildcardIcon rarity={tier} size={26} />
                {t("collection.buyWildcard")}
              </button>
              <p className={styles.note}>{t("collection.wildcardCost", { rarity: t(`rarity.${tier}`), have: held })}</p>
              <button type="button" className={styles.closeZoom} onClick={() => setZoomed(false)}>
                {t("collection.close")}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </li>
  );
}
