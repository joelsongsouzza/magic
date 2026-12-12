import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { BoosterCard } from "../../../campaign/core/boosters";
import { useCardPicture } from "../collection/useCardPicture";
import styles from "./CampaignHome.module.css";

/**
 * One card of an opened booster: its picture (a text frame while it loads),
 * the "new" and foil marks, and a click that opens it large so it can be read.
 */
export function OpenedCard({ card, fresh, rarityClass }: { card: BoosterCard; fresh: boolean; rarityClass: string }) {
  const { t } = useTranslation("campaign");
  const url = useCardPicture(card.name);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setZoomed(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [zoomed]);

  const picture = url ? (
    <img className={styles.openedImage} src={url} alt={card.name} loading="lazy" draggable={false} />
  ) : (
    <div className={styles.openedFrame} role="img" aria-label={card.name}>
      <span>{card.name}</span>
    </div>
  );

  return (
    <li className={styles.openedTile} data-testid="opened-card">
      <button type="button" className={styles.openedPicture} onClick={() => setZoomed(true)} aria-label={t("shelf.zoom", { name: card.name })}>
        {picture}
        {card.foil && <span className={styles.openedFoil}>{t("detail.boosters.foil")}</span>}
        {fresh && <span className={styles.openedNew}>{t("shelf.new")}</span>}
      </button>
      <div className={styles.openedName}>{card.name}</div>
      <div className={`${styles.openedRarity} ${rarityClass}`}>{t(`rarity.${card.rarity}`)}</div>
      {zoomed && (
        <div className={styles.openedZoom} role="dialog" aria-modal="true" aria-label={card.name} onClick={() => setZoomed(false)}>
          <div className={styles.openedZoomBody} onClick={(event) => event.stopPropagation()}>
            <div className={styles.openedZoomPicture}>{picture}</div>
            <button type="button" className={styles.secondaryButton} onClick={() => setZoomed(false)}>
              {t("shelf.closeZoom")}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
