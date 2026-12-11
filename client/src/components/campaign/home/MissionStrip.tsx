import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { MISSIONS, type MissionPeriod, type MissionReward } from "../../../campaign/config/campaignConfig";
import { refreshMissions } from "../../../campaign/core/missions";
import type { CampaignSave } from "../../../campaign/core/types";
import { localDay, useCampaignStore } from "../../../campaign/store/campaignStore";
import { RewardPicture, rewardAmount } from "./RewardArt";
import styles from "./CampaignHome.module.css";

/** The prize of a mission as the list of its parts ("180 gold + 1 closed booster"). */
export function useRewardText(): (reward: MissionReward) => string {
  const { t } = useTranslation("campaign");
  return (reward) => {
    const parts: string[] = [];
    if (reward.gold) parts.push(t("missions.reward.gold", { count: reward.gold }));
    if (reward.boosters) parts.push(t("missions.reward.boosters", { count: reward.boosters }));
    if (reward.wildcard) parts.push(t("missions.reward.wildcard", { rarity: t(`rarity.${reward.wildcard}`) }));
    return parts.join(" + ");
  };
}

const PERIODS: readonly MissionPeriod[] = ["day", "week"];

/**
 * The missions along the bottom of the Início, as prize medallions: the progress above, the picture of the prize in the middle, the amount
 * below. Hovering (or focusing, or tapping) one reveals the mission; a finished one glows and a click collects it.
 */
export function MissionStrip({ save, onNotice }: { save: CampaignSave; onNotice: (text: string) => void }) {
  const { t } = useTranslation("campaign");
  const rewardText = useRewardText();
  const [busy, setBusy] = useState(false);
  // A touch screen has no hover: a tap pins the mission open until the next tap elsewhere.
  const [pinned, setPinned] = useState<string | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pinned) return;
    const close = (event: PointerEvent) => {
      if (strip.current && !strip.current.contains(event.target as Node)) setPinned(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [pinned]);

  // The same refresh the store applies, so a board of an old day never flashes.
  const board = refreshMissions(save, localDay(new Date())).missions;

  async function collect(period: MissionPeriod, index: number, reward: MissionReward) {
    setBusy(true);
    try {
      const result = await useCampaignStore.getState().claimMission(save.id, period, index);
      onNotice(result.ok ? t("home.missionPaid", { prize: rewardText(reward) }) : t(`missions.refusals.${result.reason}`));
    } catch (cause) {
      console.error("[campaign] could not collect the mission prize:", cause);
      onNotice(t("missions.claimError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.missions} ref={strip} role="group" aria-label={t("home.missions")} data-testid="mission-strip">
      {PERIODS.map((period) => {
        const entries = period === "day" ? board.daily : board.weekly;
        const kind = t(period === "day" ? "missions.daily" : "missions.weekly");
        return (
          <ul key={period} className={styles.missionGroup} aria-label={kind}>
            {entries.map((entry, index) => {
              const def = MISSIONS[entry.id];
              const done = entry.progress >= def.target;
              const key = `${period}:${index}`;
              const text = t(`missions.items.${entry.id}`);
              const prize = `${t("missions.prize")}: ${rewardText(def.reward)}`;
              const status = entry.claimed ? t("home.missionClaimed") : done ? t("home.missionReady") : `${Math.min(entry.progress, def.target)}/${def.target}`;
              const share = Math.min(1, entry.progress / def.target);
              const amount = rewardAmount(def.reward);
              return (
                <li key={key} className={styles.mission} data-open={pinned === key} data-mission={entry.id} data-done={done} data-claimed={entry.claimed}>
                  <span className={styles.missionCount} aria-hidden="true">
                    {entry.claimed ? "✓" : `${Math.min(entry.progress, def.target)}/${def.target}`}
                  </span>
                  <button
                    type="button"
                    className={styles.medallion}
                    style={{ "--share": `${share * 360}deg` } as CSSProperties}
                    aria-label={`${kind}: ${text}. ${prize}. ${status}`}
                    aria-disabled={entry.claimed || (done && busy)}
                    onClick={() => {
                      if (done && !entry.claimed && !busy) void collect(period, index, def.reward);
                      else setPinned((open) => (open === key ? null : key));
                    }}
                  >
                    <RewardPicture reward={def.reward} size={44} />
                    {amount && <span className={styles.medallionAmount}>{amount}</span>}
                  </button>
                  <span className={styles.missionTip} role="tooltip">
                    <span className={styles.missionTipKind}>{kind}</span>
                    <span className={styles.missionTipText}>{text}</span>
                    <span className={styles.missionTipPrize}>{prize}</span>
                    <span className={styles.missionTipStatus}>{status}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        );
      })}
      <Link to={`/campaign/${save.id}/missions`} className={styles.missionsAll} aria-label={t("home.missionsAll")} title={t("home.missionsAll")}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
        </svg>
      </Link>
    </div>
  );
}
