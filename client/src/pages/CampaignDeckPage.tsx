import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";

import { useAudioContext } from "../audio/useAudioContext";
import { CampaignTopBar } from "../components/campaign/home/CampaignTopBar";
import { DeckEditorScreen } from "../components/campaign/decks/DeckEditorScreen";
import { useCampaignStore } from "../campaign/store/campaignStore";
import { useLimitedPools } from "../campaign/useLimitedPools";

/** Campaign deck builder, full screen under the campaign's own top bar: cards come only from the campaign's collection. */
export function CampaignDeckPage() {
  const { t } = useTranslation("campaign");
  const { id = "", deckId = "" } = useParams();
  useAudioContext("menu");

  const status = useCampaignStore((s) => s.status);
  const save = useCampaignStore((s) => s.saves.find((x) => x.id === id));
  const stored = save?.decks.find((d) => d.id === deckId);
  const { pools, failed } = useLimitedPools();

  useEffect(() => {
    if (useCampaignStore.getState().status === "idle") void useCampaignStore.getState().hydrate();
  }, []);

  if (!save) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-gray-950 px-6 text-center text-white">
        <p className="text-sm text-white/70">{status === "ready" ? t("detail.notFound") : t("list.loading")}</p>
        <Link to="/campaign" className="text-sm text-amber-200 underline underline-offset-2">{t("detail.backToList")}</Link>
      </div>
    );
  }

  let body;
  if (status === "ready" && !stored) body = <Message>{t("deck.notFound")}</Message>;
  else if (failed) body = <Message tone="error">{t("detail.boosters.loadError")}</Message>;
  else if (!stored || !pools) body = <Message>{t("detail.boosters.loading")}</Message>;
  // Keyed by deck so switching decks starts a fresh draft.
  else body = <DeckEditorScreen key={stored.id} save={save} stored={stored} pools={pools} />;

  return (
    <div className="min-h-screen bg-gray-950">
      <CampaignTopBar save={save} />
      {body}
    </div>
  );
}

function Message({ children, tone }: { children: string; tone?: "error" }) {
  return (
    <p className={`px-6 pt-24 text-center text-sm ${tone === "error" ? "text-red-200" : "text-white/70"}`}>{children}</p>
  );
}
