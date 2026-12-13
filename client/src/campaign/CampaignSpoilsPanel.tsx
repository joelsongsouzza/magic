import { useState } from "react";
import { useTranslation } from "react-i18next";

import { menuButtonClass } from "../components/menu/buttonStyles";
import { useCardPicture } from "../components/campaign/collection/useCardPicture";
import type { PendingSpoil, SpoilCard } from "./core/types";
import { useCampaignStore } from "./store/campaignStore";

/** The printing key is `SET:number`; the picture shows exactly that edition's print. */
function printingOf(key: string): { setCode: string; collectorNumber: string } {
  const [setCode = "", collectorNumber = ""] = key.split(":");
  return { setCode, collectorNumber };
}

/** One card of the offer: its picture (a name frame while it loads), rarity and the take button. */
function SpoilOption({ card, busy, onTake }: { card: SpoilCard; busy: boolean; onTake: () => void }) {
  const { t } = useTranslation("campaign");
  const url = useCardPicture(card.name, printingOf(card.key));
  return (
    <li className="flex w-44 flex-col items-center gap-2 rounded-lg border border-white/15 bg-black/40 p-2 text-sm text-white">
      {url ? (
        <img src={url} alt={card.name} loading="lazy" draggable={false} className="w-full rounded-[4.5%]" />
      ) : (
        <div role="img" aria-label={card.name} className="flex aspect-[5/7] w-full items-center justify-center rounded-lg bg-white/10 p-2 text-center">
          {card.name}
        </div>
      )}
      <span>
        {card.name} <span className="text-white/50">({t(`rarity.${card.rarity}`)})</span>
      </span>
      <button type="button" disabled={busy} onClick={onTake} className={menuButtonClass({ tone: "emerald", size: "sm", disabled: busy })}>
        {t("quick.spoils.take")}
      </button>
    </li>
  );
}

/**
 * A spoil offer waiting for a choice: 1 card of up to 3 from the beaten enemy
 * deck. The offer stays in the save until a card is taken.
 */
export function CampaignSpoilsPanel({
  saveId,
  offer,
  onTaken,
}: {
  saveId: string;
  offer: PendingSpoil;
  /** Called after the card is in the collection (the offer is gone from the save by then). */
  onTaken: (cardName: string, completedEditions: readonly string[]) => void;
}) {
  const { t } = useTranslation("campaign");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function take(key: string) {
    setBusy(true);
    setFailed(false);
    try {
      const result = await useCampaignStore.getState().claimSpoil(saveId, offer.matchId, key);
      if (result.ok) onTaken(offer.options.find((card) => card.key === key)?.name ?? key, result.completedEditions ?? []);
      else setFailed(true);
    } catch (cause) {
      console.error("[campaign] could not take the spoil:", cause);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={t("quick.spoils.title")} className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-white">{t("quick.spoils.title")}</h3>
      <p className="text-sm text-white/65">{t("quick.spoils.body")}</p>
      <ul className="flex flex-wrap gap-2">
        {offer.options.map((card) => (
          <SpoilOption key={card.key} card={card} busy={busy} onTake={() => void take(card.key)} />
        ))}
      </ul>
      {failed && <p className="text-sm text-red-300">{t("quick.spoils.error")}</p>}
    </section>
  );
}
