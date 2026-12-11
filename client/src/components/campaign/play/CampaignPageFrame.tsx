import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useAudioContext } from "../../../audio/useAudioContext";
import type { CampaignSave } from "../../../campaign/core/types";
import { useCampaignStore } from "../../../campaign/store/campaignStore";
import "../home/campaignFonts";
import { CampaignTopBar } from "../home/CampaignTopBar";
import styles from "./Play.module.css";

/**
 * The frame of the campaign's play screens (quick match, training, tournaments): full screen, the campaign's top bar, a title and its
 * subtitle, and the campaign handed to `children` once it is loaded (a message when it does not exist).
 */
export function CampaignPageFrame({
  id,
  title,
  subtitle,
  children,
}: {
  id: string;
  title: string;
  subtitle: string;
  children: (save: CampaignSave) => ReactNode;
}) {
  const { t } = useTranslation("campaign");
  useAudioContext("menu");
  const status = useCampaignStore((s) => s.status);
  const save = useCampaignStore((s) => s.saves.find((x) => x.id === id));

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
  return (
    <div className="min-h-screen bg-gray-950">
      <CampaignTopBar save={save} />
      <div className={styles.screen} data-testid="play-screen">
        <div className={styles.shell}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
          <div className={styles.stack}>{children(save)}</div>
        </div>
      </div>
    </div>
  );
}
