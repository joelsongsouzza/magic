import { useTranslation } from "react-i18next";

import type { ShopOffer } from "../../../campaign/core/dailyShop";
import { CoinIcon } from "../home/RewardArt";
import { useCardPicture } from "../collection/useCardPicture";
import styles from "./Shop.module.css";

/** A card of the day's shop: its picture (a text frame while it loads), its tags, its price and the way to buy it; a sold one is dimmed. */
function OfferTile({ offer, sold, gold, busy, onBuy }: { offer: ShopOffer; sold: boolean; gold: number; busy: boolean; onBuy: () => void }) {
  const { t } = useTranslation("campaign");
  const url = useCardPicture(offer.name);
  const poor = gold < offer.price;
  return (
    <li className={styles.offer} data-sold={sold} data-foil={offer.foil || undefined} data-rarity={offer.tier}>
      <div className={styles.picture}>
        {url ? (
          <img src={url} alt={offer.name} loading="lazy" draggable={false} />
        ) : (
          <div className={styles.frame} role="img" aria-label={offer.name}>{offer.name}</div>
        )}
      </div>
      <div className={styles.offerName}>{offer.name}</div>
      <div className={styles.tags}>
        <span className={styles.tag}>{t(`rarity.${offer.tier}`)}</span>
        {offer.foil && <span className={`${styles.tag} ${styles.tagFoil}`}>{t("detail.boosters.foil")}</span>}
        <span className={styles.tagCode}>{offer.setCode}</span>
      </div>
      <div className={styles.offerBuy}>
        <span className={styles.offerPrice} data-poor={!sold && poor ? "true" : undefined}>
          <CoinIcon size={17} />
          {offer.price}
        </span>
        {sold ? (
          <span className={styles.sold}>{t("shop.sold")}</span>
        ) : (
          <button type="button" className={styles.smallPrimary} disabled={busy || poor} onClick={onBuy} aria-label={`${t("shop.buy")} ${offer.name}`}>
            {t("shop.buy")}
          </button>
        )}
      </div>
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
