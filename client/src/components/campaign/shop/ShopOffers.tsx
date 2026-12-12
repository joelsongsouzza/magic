import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ShopOffer } from "../../../campaign/core/dailyShop";
import { CoinIcon } from "../home/RewardArt";
import { useCardPicture } from "../collection/useCardPicture";
import styles from "./Shop.module.css";

/** A card of the day's shop: its picture (click to zoom), its tags, and one full-width button with its price that buys it; a sold one is dimmed. */
function OfferTile({ offer, sold, gold, busy, onBuy }: { offer: ShopOffer; sold: boolean; gold: number; busy: boolean; onBuy: () => void }) {
  const { t } = useTranslation("campaign");
  const url = useCardPicture(offer.name);
  const [zoomed, setZoomed] = useState(false);
  const poor = gold < offer.price;

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setZoomed(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomed]);

  const picture = url ? (
    <img src={url} alt={offer.name} loading="lazy" draggable={false} />
  ) : (
    <div className={styles.frame} role="img" aria-label={offer.name}>{offer.name}</div>
  );

  return (
    <li className={styles.offer} data-sold={sold} data-foil={offer.foil || undefined} data-rarity={offer.tier}>
      <button type="button" className={styles.picture} onClick={() => setZoomed(true)} aria-label={t("shop.zoom", { name: offer.name })}>
        {picture}
      </button>
      <div className={styles.offerName}>{offer.name}</div>
      <div className={styles.tags}>
        <span className={styles.tag}>{t(`rarity.${offer.tier}`)}</span>
        {offer.foil && <span className={`${styles.tag} ${styles.tagFoil}`}>{t("detail.boosters.foil")}</span>}
        <span className={styles.tagCode}>{offer.setCode}</span>
      </div>
      {sold ? (
        <div className={styles.sold}>{t("shop.sold")}</div>
      ) : (
        <button
          type="button"
          className={styles.priceButton}
          data-poor={poor || undefined}
          disabled={busy || poor}
          onClick={onBuy}
          aria-label={`${t("shop.buy")} ${offer.name}`}
        >
          <CoinIcon size={20} />
          {offer.price}
        </button>
      )}
      {zoomed && (
        <div className={styles.zoom} role="dialog" aria-modal="true" aria-label={offer.name} onClick={() => setZoomed(false)}>
          <div className={styles.zoomPicture} data-foil={offer.foil || undefined} onClick={(event) => event.stopPropagation()}>{picture}</div>
        </div>
      )}
    </li>
  );
}

/** The shelf of the day's offers. */
export function OfferGrid({
  offers, purchased, gold, busy, onBuy,
}: {
  offers: readonly ShopOffer[];
  purchased: readonly number[];
  gold: number;
  busy: boolean;
  onBuy: (index: number) => void;
}) {
  return (
    <ul className={styles.offers}>
      {offers.map((offer) => (
        <OfferTile key={offer.index} offer={offer} sold={purchased.includes(offer.index)} gold={gold} busy={busy} onBuy={() => onBuy(offer.index)} />
      ))}
    </ul>
  );
}
