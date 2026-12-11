import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";

import { CampaignPageFrame } from "../components/campaign/play/CampaignPageFrame";
import playStyles from "../components/campaign/play/Play.module.css";
import type { CampaignSave } from "../campaign/core/types";
import { buildCatalog } from "../campaign/core/collection";
import { computeStats, type WinTally } from "../campaign/core/stats";
import { useLimitedPools } from "../campaign/useLimitedPools";

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <div className={playStyles.figure}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Tally({ rows, label }: { rows: readonly WinTally[]; label: (row: WinTally) => string }) {
  const { t } = useTranslation("campaign");
  return (
    <ul className={playStyles.rows}>
      {rows.map((row) => (
        <li key={row.label} className={playStyles.row}>
          <span className={playStyles.rowName}>{label(row)}</span>
          <span className={playStyles.track} aria-hidden="true">
            <span style={{ width: `${row.played > 0 ? (row.wins / row.played) * 100 : 0}%` }} />
          </span>
          <span className={playStyles.rowValue}>{t("stats.record", { wins: row.wins, played: row.played })}</span>
        </li>
      ))}
    </ul>
  );
}

function StatsBody({ save }: { save: CampaignSave }) {
  const { t } = useTranslation("campaign");
  const { pools } = useLimitedPools();
  const stats = useMemo(() => (pools ? computeStats(save, buildCatalog(pools)) : null), [save, pools]);
  const colorName = (code: string) => t(`quick.colors.${code as "W"}`, { defaultValue: code });
  const editionName = (code: string) => pools?.[code]?.name ?? code;
  if (!stats) return <p className={playStyles.muted}>{t("detail.boosters.loading")}</p>;
  return (
    <>
      <section className={playStyles.panel}>
        <h2 className={playStyles.panelTitle}>{t("stats.matches")}</h2>
        {stats.played === 0 && <p className={playStyles.muted} style={{ marginBottom: 12 }}>{t("stats.noMatches")}</p>}
        <dl className={playStyles.figures}>
          <Figure label={t("stats.played")} value={stats.played} />
          <Figure label={t("stats.wins")} value={stats.wins} />
          <Figure label={t("stats.winRate")} value={stats.winRate === null ? "—" : `${Math.round(stats.winRate * 100)}%`} />
          <Figure label={t("stats.currentStreak")} value={stats.currentStreak} />
          <Figure label={t("stats.bestStreak")} value={stats.bestStreak} />
          <Figure label={t("stats.totalGold")} value={stats.totalGold} />
        </dl>
      </section>

      {stats.byDeck.length > 0 && (
        <section className={playStyles.panel}>
          <h2 className={playStyles.panelTitle}>{t("stats.byDeck")}</h2>
          <Tally rows={stats.byDeck} label={(row) => row.label} />
        </section>
      )}
      {stats.byEnemyColor.length > 0 && (
        <section className={playStyles.panel}>
          <h2 className={playStyles.panelTitle}>{t("stats.byEnemyColor")}</h2>
          <Tally rows={stats.byEnemyColor} label={(row) => colorName(row.label)} />
        </section>
      )}
      {stats.topCards.length > 0 && (
        <section className={playStyles.panel}>
          <h2 className={playStyles.panelTitle}>{t("stats.topCards")}</h2>
          <ol className={playStyles.rows}>
            {stats.topCards.map((card) => (
              <li key={card.key} className={playStyles.row} style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                <span className={playStyles.rowName}>{card.name}</span>
                <span className={playStyles.rowValue}>{t("stats.copiesInWins", { count: card.copies })}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className={playStyles.panel}>
        <h2 className={playStyles.panelTitle}>{t("stats.collection")}</h2>
        <dl className={playStyles.figures}>
          <Figure label={t("stats.boostersOpened")} value={stats.boostersOpened} />
          <Figure label={t("stats.rareOwned")} value={stats.rareOwned} />
          <Figure label={t("stats.mythicOwned")} value={stats.mythicOwned} />
        </dl>
        {stats.byEdition.length > 0 && (
          <ul className={playStyles.rows} style={{ marginTop: 14 }}>
            {stats.byEdition.map((edition) => (
              <li key={edition.setCode} className={playStyles.row} style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                <span className={playStyles.rowName}>{editionName(edition.setCode)} ({edition.setCode})</span>
                <span className={playStyles.rowValue}>{t("stats.holdings", { copies: edition.copies, unique: edition.unique })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Statistics of one campaign, all computed by `core/stats.ts` from the history and the inventory. */
export function CampaignStatsPage() {
  const { t } = useTranslation("campaign");
  const { id = "" } = useParams();
  return (
    <CampaignPageFrame id={id} title={t("stats.title")} subtitle={t("stats.description")}>
      {(save) => <StatsBody save={save} />}
    </CampaignPageFrame>
  );
}
