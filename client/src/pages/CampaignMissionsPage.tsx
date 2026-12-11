import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";

import { CampaignPageFrame } from "../components/campaign/play/CampaignPageFrame";
import playStyles from "../components/campaign/play/Play.module.css";
import { MISSIONS, type MissionPeriod, type MissionReward } from "../campaign/config/campaignConfig";
import { refreshMissions } from "../campaign/core/missions";
import { daysUntilNextWeek } from "../campaign/core/tournament";
import type { CampaignSave, MissionEntry } from "../campaign/core/types";
import { localDay, useCampaignStore } from "../campaign/store/campaignStore";

/** The prize of a mission as the list of its parts ("180 gold", "1 closed booster", …). */
function RewardText({ reward }: { reward: MissionReward }) {
  const { t } = useTranslation("campaign");
  const parts: string[] = [];
  if (reward.gold) parts.push(t("missions.reward.gold", { count: reward.gold }));
  if (reward.boosters) parts.push(t("missions.reward.boosters", { count: reward.boosters }));
  if (reward.wildcard) parts.push(t("missions.reward.wildcard", { rarity: t(`rarity.${reward.wildcard}`) }));
  return <>{parts.join(" + ")}</>;
}

interface BoardProps {
  period: MissionPeriod;
  entries: readonly MissionEntry[];
  busy: string | null;
  note: string;
  onClaim: (period: MissionPeriod, index: number) => void;
}

/** One board (daily or weekly): each mission with its progress bar and its collect button. */
function MissionBoardPanel({ period, entries, busy, note, onClaim }: BoardProps) {
  const { t } = useTranslation("campaign");
  return (
    <>
      <section className={playStyles.panel}>
        <h2 className={playStyles.panelTitle}>{t(`missions.${period === "day" ? "daily" : "weekly"}`)}</h2>
        <ul className={playStyles.missions}>
          {entries.map((entry, index) => {
            const mission = MISSIONS[entry.id];
            const done = entry.progress >= mission.target;
            const key = `${period}:${index}`;
            return (
              <li key={key} className={playStyles.mission} data-done={done}>
                <div>
                  <p className={playStyles.missionName}>{t(`missions.items.${entry.id}`)}</p>
                  <p className={playStyles.missionPrize}>
                    {t("missions.prize")}: <RewardText reward={mission.reward} />
                  </p>
                </div>
                <span className={playStyles.missionCount}>{entry.progress}/{mission.target}</span>
                {entry.claimed ? (
                  <span className={playStyles.claimed}>{t("missions.claimed")}</span>
                ) : (
                  <button type="button" disabled={!done || busy !== null} onClick={() => onClaim(period, index)} className={playStyles.primary}>
                    {busy === key ? t("missions.claiming") : t("missions.claim")}
                  </button>
                )}
                <span
                  role="progressbar"
                  aria-label={t(`missions.items.${entry.id}`)}
                  aria-valuemin={0}
                  aria-valuemax={mission.target}
                  aria-valuenow={entry.progress}
                  className={playStyles.track}
                >
                  <span style={{ width: `${Math.min(100, (entry.progress / mission.target) * 100)}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <p className={playStyles.smallNote}>{note}</p>
    </>
  );
}

function Boards({ save }: { save: CampaignSave }) {
  const { t } = useTranslation("campaign");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const now = new Date();
  // Shown through the same refresh the store applies, so a board of an old day never flashes.
  const board = refreshMissions(save, localDay(now)).missions;

  async function claim(period: MissionPeriod, index: number) {
    setBusy(`${period}:${index}`);
    setMessage(null);
    try {
      const result = await useCampaignStore.getState().claimMission(save.id, period, index);
      if (!result.ok) setMessage(t(`missions.refusals.${result.reason}`));
    } catch (cause) {
      console.error("[campaign] could not collect the mission prize:", cause);
      setMessage(t("missions.claimError"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {message && <p role="alert" className={playStyles.error}>{message}</p>}
      <MissionBoardPanel period="day" entries={board.daily} busy={busy} note={t("missions.dailyResets")} onClaim={(p, i) => void claim(p, i)} />
      <MissionBoardPanel period="week" entries={board.weekly} busy={busy} note={t("missions.weeklyResets", { count: daysUntilNextWeek(now) })} onClaim={(p, i) => void claim(p, i)} />
    </>
  );
}

/** Daily and weekly missions: progress comes from play; the prize is collected by hand. */
export function CampaignMissionsPage() {
  const { t } = useTranslation("campaign");
  const { id = "" } = useParams();

  useEffect(() => {
    void (async () => {
      const store = useCampaignStore.getState();
      if (store.status === "idle") await store.hydrate();
      await useCampaignStore.getState().refreshMissions(id);
    })();
  }, [id]);

  return (
    <CampaignPageFrame id={id} title={t("missions.title")} subtitle={t("missions.description")}>
      {(save) => <Boards save={save} />}
    </CampaignPageFrame>
  );
}
