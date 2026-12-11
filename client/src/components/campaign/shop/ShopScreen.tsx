import { useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import { buildCatalog } from "../../../campaign/core/collection";
import { dailyOffers, shopForDay, type DailyBuyRefusal } from "../../../campaign/core/dailyShop";
import type { CampaignSave } from "../../../campaign/core/types";
import { boosterPrice, type BoosterBundle, type BoosterPurchase, type BuyRefusal } from "../../../campaign/core/shop";
import { boosterEditions } from "../../../campaign/persistence/limitedPools";
import { localDay, useCampaignStore } from "../../../campaign/store/campaignStore";
import { useLimitedPools } from "../../../campaign/useLimitedPools";
import "../home/campaignFonts";
import { CoinIcon, PackPicture } from "../home/RewardArt";
import { BoosterPack, editionHue } from "./BoosterPack";
import { OfferGrid } from "./ShopOffers";
import styles from "./Shop.module.css";

type ShopReason = BuyRefusal | DailyBuyRefusal | "unknown-campaign";

/** The Loja: boosters of any edition on a stage, and the day's shop of ten cards. */
export function ShopScreen({ save }: { save: CampaignSave }) {
  const { t } = useTranslation("campaign");
  const { pools, failed } = useLimitedPools();
  const [edition, setEdition] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const editions = useMemo(() => (pools ? boosterEditions(pools) : []), [pools]);
  const selected = edition || editions[0]?.code || "";
  const chosen = editions.find((e) => e.code === selected);
  const catalog = useMemo(() => (pools ? buildCatalog(pools) : null), [pools]);
  const today = localDay(new Date());
  const offers = useMemo(() => (catalog ? dailyOffers(save.seed, today, catalog) : []), [save.seed, catalog, today]);
  const purchased = shopForDay(save.shop, today).purchased;

  async function run(action: () => Promise<{ ok: true } | { ok: false; reason: ShopReason }>, okText: string) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await action();
      setMessage(result.ok ? { tone: "ok", text: okText } : { tone: "error", text: t(`shop.refusal.${result.reason}`) });
    } catch (cause) {
      console.error("[campaign] shop action failed:", cause);
      setMessage({ tone: "error", text: t("shop.refusal.failed") });
    } finally {
      setBusy(false);
    }
  }
  const buy = (purchase: BoosterPurchase) =>
    run(() => useCampaignStore.getState().buyBoosters(save.id, purchase), t("shop.bought", { count: purchase.bundle }));

  const options: { purchase: BoosterPurchase; label: string; count: number }[] = [
    { purchase: { kind: "edition", setCode: selected, bundle: 1 }, label: t("shop.buyOne"), count: 1 },
    { purchase: { kind: "edition", setCode: selected, bundle: 10 }, label: t("shop.buyTen"), count: 10 },
    { purchase: { kind: "random", bundle: 1 as BoosterBundle }, label: t("shop.randomOne"), count: 1 },
    { purchase: { kind: "random", bundle: 10 as BoosterBundle }, label: t("shop.randomTen"), count: 10 },
  ];

  return (
    <div className={styles.screen} data-testid="shop-screen">
      <div className={styles.shell}>
        <h1 className={styles.title}>{t("shop.title")}</h1>
        <p className={styles.gold}><CoinIcon size={20} />{t("status.gold", { gold: save.gold })}</p>
        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? styles.error : styles.ok}>
            {message.text}
          </p>
        )}
        {failed ? (
          <p className={styles.error}>{t("detail.boosters.loadError")}</p>
        ) : !pools || !catalog ? (
          <p className={styles.note}>{t("detail.boosters.loading")}</p>
        ) : (
          <>
            <section className={styles.market} aria-labelledby="shop-boosters">
              <div className={styles.stage} style={chosen ? ({ "--hue": editionHue(chosen.code) } as CSSProperties) : undefined} aria-hidden="true">
                {chosen && (
                  <>
                    <div className={styles.packs}>
                      <BoosterPack edition={chosen.code} name={chosen.name} kindLabel={t("shop.boosters")} size="md" />
                    </div>
                    <p className={styles.stageName}>{chosen.name}</p>
                  </>
                )}
              </div>
              <div className={styles.buy}>
                <h2 id="shop-boosters" className={styles.sectionTitle}><PackPicture size={26} />{t("shop.boosters")}</h2>
                <label className={styles.editionField}>
                  <span className={styles.label}>{t("detail.boosters.edition")}</span>
                  <select className={styles.select} value={selected} onChange={(e) => setEdition(e.target.value)}>
                    {editions.map((e) => (
                      <option key={e.code} value={e.code}>{e.name} ({e.code})</option>
                    ))}
                  </select>
                </label>
                <div className={styles.options}>
                  {options.map(({ purchase, label, count }) => {
                    const price = boosterPrice(purchase);
                    const poor = save.gold < price;
                    const off = busy || poor || (purchase.kind === "edition" && !selected);
                    return (
                      <button
                        key={label}
                        type="button"
                        className={styles.option}
                        disabled={off}
                        aria-label={`${label} · ${t("status.gold", { gold: price })}`}
                        onClick={() => void buy(purchase)}
                      >
                        <span className={styles.optionTop} aria-hidden="true"><PackPicture size={30} /><span className={styles.optionCount}>×{count}</span></span>
                        <span className={styles.optionName} aria-hidden="true">{label}</span>
                        <span className={styles.optionPrice} aria-hidden="true"><CoinIcon size={20} />{price}</span>
                        <span className={styles.optionNote} aria-hidden="true">{poor ? t("shop.notEnough") : " "}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className={styles.shelf} aria-labelledby="shop-daily">
              <h2 id="shop-daily" className={styles.sectionTitle}>{t("shop.daily")}</h2>
              <p className={styles.note}>{t("shop.dailyHint")}</p>
              <OfferGrid
                offers={offers}
                purchased={purchased}
                gold={save.gold}
                busy={busy}
                onBuy={(index) => {
                  const offer = offers.find((o) => o.index === index);
                  void run(() => useCampaignStore.getState().buyDailyCard(save.id, index), t("shop.cardBought", { name: offer?.name ?? "" }));
                }}
              />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
