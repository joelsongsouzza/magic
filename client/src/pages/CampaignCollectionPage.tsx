import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";

import { useAudioContext } from "../audio/useAudioContext";
import { CampaignTopBar } from "../components/campaign/home/CampaignTopBar";
import { CollectionScreen } from "../components/campaign/collection/CollectionScreen";
import { useCampaignStore } from "../campaign/store/campaignStore";

/** Collection of one campaign, in the Arena's layout, under the campaign's own top bar (full screen, outside the app shell). */
export function CampaignCollectionPage() {
  const { t } = useTranslation("campaign");
  const { id = "" } = useParams();
  useAudioContext("menu");

  const status = useCampaignStore((s) => s.status);
  const save = useCampaignStore((s) => s.saves.find((x) => x.id === id));

  useEffect(() => {
    if (useCampaignStore.getState().status === "idle") void useCampaignStore.getState().hydrate();
  }, []);

  if (!save) {
    const missing = status === "ready";
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-gray-950 px-6 text-center text-white">
        <p className="text-sm text-white/70">{missing ? t("detail.notFound") : t("list.loading")}</p>
        <Link to="/campaign" className="text-sm text-amber-200 underline underline-offset-2">
          {t("detail.backToList")}
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <CampaignTopBar save={save} />
      <CollectionScreen save={save} />
    </div>
  );
}
