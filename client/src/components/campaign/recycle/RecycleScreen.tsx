import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { RECYCLE_INPUT_COUNT } from "../../../campaign/config/campaignConfig";
import { foilKey } from "../../../campaign/core/cardKey";
import { buildCatalog, ownedCards } from "../../../campaign/core/collection";
import type { Rarity } from "../../../campaign/core/limitedPool";
import { rarityTier } from "../../../campaign/core/rarity";
import { copiesInDecks, duplicateSelections, editionsWithDuplicates } from "../../../campaign/core/recycle";
import type { CampaignSave } from "../../../campaign/core/types";
import { boosterEditions } from "../../../campaign/persistence/limitedPools";
import { useCampaignStore, type RecycledCard } from "../../../campaign/store/campaignStore";
import { useLimitedPools } from "../../../campaign/useLimitedPools";
import "../home/campaignFonts";
import { OpenedCard, OpenedResults } from "../home/OpenedCard";
import opened from "../home/CampaignHome.module.css";
import { useCardPicture } from "../collection/useCardPicture";
import { EditionCarousel } from "../shop/EditionCarousel";
import { RecycleFusion } from "./RecycleFusion";
import styles from "./Recycle.module.css";

const TIERS = ["common", "uncommon", "rare"] as const; // mythics cannot be recycled
type Tier = (typeof TIERS)[number];
const NEXT: Record<Tier, Rarity> = { common: "uncommon", uncommon: "rare", rare: "mythic" };

interface Row {
  key: string;
  name: string;
  rarity: Rarity;
  normal: number;
  foil: number;
  available: number;
}

/** One card to recycle: its picture, how many are free and the − / + that pick copies of it. */
function RecycleCard({ row, picked, full, onChange }: { row: Row; picked: number; full: boolean; onChange: (delta: number) => void }) {
  const { t } = useTranslation("campaign");
  const url = useCardPicture(row.name);
  return (
    <li className={styles.tile} data-picked={picked > 0 || undefined} data-rarity={row.rarity}>
      <div className={styles.picture}>
        {url ? <img src={url} alt={row.name} loading="lazy" draggable={false} /> : <div className={styles.frame} role="img" aria-label={row.name}>{row.name}</div>}
        {picked > 0 && <span className={styles.pickedBadge}>{picked}</span>}
      </div>
      <div className={styles.tileName}>{row.name}</div>
      <div className={styles.tileControls}>
        <button type="button" className={styles.round} aria-label={t("recycle.less", { name: row.name })} disabled={picked === 0} onClick={() => onChange(-1)}>−</button>
        <span className={styles.free}>×{row.available}</span>
        <button type="button" className={styles.round} aria-label={t("recycle.more", { name: row.name })} disabled={full || picked >= row.available} onClick={() => onChange(1)}>+</button>
      </div>
    </li>
  );
}

/** The Reciclar tab of the Coleção: ten cards of one edition and rarity become one random card of the next rarity. */
export function RecycleScreen({ save }: { save: CampaignSave }) {
  const { t } = useTranslation("campaign");
  const { pools, failed } = useLimitedPools();
  const [edition, setEdition] = useState("");
  const [tier, setTier] = useState<Tier>("common");
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [fusion, setFusion] = useState<{ name: string; rarity: Rarity | null; fresh: boolean } | null>(null);
  const [rewards, setRewards] = useState<RecycledCard[]>([]);
  const [busy, setBusy] = useState(false);

  const editions = useMemo(() => (pools ? boosterEditions(pools) : []), [pools]);
  const catalog = useMemo(() => (pools ? buildCatalog(pools) : null), [pools]);
  const selected = edition || editions[0]?.code || "";

  // Cards of this edition and rarity the player may spend: owned copies minus those in decks.
  const rows: Row[] = useMemo(() => {
    if (!catalog) return [];
    const locked = copiesInDecks(save);
    return ownedCards(save.inventory, catalog)
      .filter((c) => c.setCode === selected && rarityTier(c.rarity) === tier)
      .map((c) => ({ ...c, available: c.normal + c.foil - (locked.get(c.key) ?? 0) }))
      .filter((c) => c.available > 0);
  }, [save, catalog, selected, tier]);

  const total = Object.values(picked).reduce((sum, n) => sum + n, 0);
  // The automatic mode follows the chosen edition and rarity, exactly like the card list below.
  // One pass per rarity of the chosen edition: the button reads its own rarity, the select marks the rest.
  const batches = useMemo(
    () => Object.fromEntries(TIERS.map((r) => [r, catalog ? duplicateSelections(save, catalog, { setCode: selected, tier: r }) : []])) as Record<Tier, Record<string, number>[]>,
    [save, catalog, selected],
  );
  const duplicates = batches[tier];
  // Editions where the automatic mode has a full batch for the chosen rarity (marked on the carousel).
  const autoEditions = useMemo(() => (catalog ? editionsWithDuplicates(save, catalog, tier) : new Set<string>()), [save, catalog, tier]);

  /** Selection by printing → inventory keys: non-foil copies go first, foil copies after. */
  const toSelection = (counts: Record<string, number>) => {
    const out: Record<string, number> = {};
    for (const [key, n] of Object.entries(counts)) {
      const row = rows.find((r) => r.key === key);
      const normal = Math.min(n, row?.normal ?? n);
      if (normal > 0) out[key] = normal;
      if (n > normal) out[foilKey(key)] = n - normal;
    }
    return out;
  };

  async function run(selection: Record<string, number> | "duplicates") {
    setBusy(true);
    setMessage(null);
    try {
      const result = await useCampaignStore.getState().recycle(save.id, selection, { setCode: selected, tier });
      if (result.ok) {
        if (selection === "duplicates") {
          setRewards(result.received);
        } else {
          const { name, rarity, fresh } = result.received[0];
          setMessage({ tone: "ok", text: t("recycle.received", { name }) });
          setFusion({ name, rarity, fresh });
        }
        setPicked({});
      } else {
        setMessage({ tone: "error", text: t(`recycle.refusal.${result.reason}`) });
      }
    } catch (cause) {
      console.error("[campaign] recycle failed:", cause);
      setMessage({ tone: "error", text: t("recycle.refusal.failed") });
    } finally {
      setBusy(false);
    }
  }

  const change = (key: string, delta: number) =>
    setPicked((prev) => {
      const next = Math.max(0, (prev[key] ?? 0) + delta);
      const copy = { ...prev, [key]: next };
      if (next === 0) delete copy[key];
      return copy;
    });

  const newCards = rewards.filter((card) => card.fresh).length;
  const ready = total === RECYCLE_INPUT_COUNT;
  const share = Math.min(100, (total / RECYCLE_INPUT_COUNT) * 100);

  return (
    <div className={styles.screen} data-testid="recycle-screen">
      <div className={styles.shell}>
        <nav className={styles.parts} aria-label={t("collection.parts")}>
          <Link className={styles.part} to={`/campaign/${save.id}/collection`}>{t("collection.cards")}</Link>
          <span className={styles.partActive} aria-current="page">{t("collection.recycle")}</span>
        </nav>
        <h1 className={styles.title}>{t("recycle.title")}</h1>
        <p className={styles.summary}>{t("recycle.description", { count: RECYCLE_INPUT_COUNT })}</p>

        {message && (
          <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? styles.error : styles.ok}>{message.text}</p>
        )}
        {failed ? (
          <p className={styles.error}>{t("detail.boosters.loadError")}</p>
        ) : !pools || !catalog ? (
          <p className={styles.note}>{t("detail.boosters.loading")}</p>
        ) : (
          <>
            <EditionCarousel
              editions={editions}
              selected={selected}
              onSelect={(code) => { setEdition(code); setPicked({}); }}
              flagged={{ codes: autoEditions, label: t("recycle.autoReady") }}
            />
            <p className={styles.legend}><span className={styles.legendMark} aria-hidden="true">♻</span> {t("recycle.autoLegend")}</p>
            <div className={styles.toolbar}>
              <label className={styles.fieldBox}>
                <span className={styles.label}>{t("collection.rarity")}</span>
                <select className={styles.field} value={tier} onChange={(e) => { setTier(e.target.value as Tier); setPicked({}); }}>
                  {TIERS.map((r) => (
                    <option key={r} value={r}>{batches[r].length > 0 ? t("recycle.rarityAuto", { rarity: t(`rarity.${r}`) }) : t(`rarity.${r}`)}</option>
                  ))}
                </select>
              </label>
              <p className={styles.yields}>{t("recycle.yields", { from: t(`rarity.${tier}`), to: t(`rarity.${NEXT[tier]}`) })}</p>
            </div>

            <div className={styles.actionBar}>
              <div className={styles.progress}>
                <span>{t("recycle.selected", { count: total, total: RECYCLE_INPUT_COUNT })}</span>
                <span className={styles.meter} aria-hidden="true"><span style={{ width: `${share}%` }} /></span>
              </div>
              <button type="button" className={styles.primary} disabled={busy || !ready} onClick={() => void run(toSelection(picked))}>
                {t("recycle.do", { count: total, total: RECYCLE_INPUT_COUNT })}
              </button>
              <button type="button" className={styles.secondary} disabled={busy || duplicates.length === 0} title={duplicates.length === 0 ? t("recycle.autoNone") : undefined} onClick={() => void run("duplicates")}>
                {t("recycle.duplicates", { count: duplicates.length })}
              </button>
              <button type="button" className={styles.secondary} disabled={total === 0} onClick={() => setPicked({})}>{t("recycle.clear")}</button>
            </div>

            {rows.length === 0 ? (
              <p className={styles.note}>{t("recycle.none")}</p>
            ) : (
              <ul className={styles.grid}>
                {rows.map((row) => (
                  <RecycleCard key={row.key} row={row} picked={picked[row.key] ?? 0} full={total >= RECYCLE_INPUT_COUNT} onChange={(d) => change(row.key, d)} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      {rewards.length > 0 && (
        <OpenedResults title={t("recycle.results", { count: rewards.length })} onClose={() => setRewards([])}>
          <div className={opened.openedSummary}>
            <p className={opened.summaryItem}>
              {newCards > 0 ? t("shelf.summary.newCards", { count: newCards }) : t("shelf.summary.noNewCards")}
            </p>
          </div>
          <ul className={opened.openedGrid}>
            {rewards.map((card, i) => (
              <OpenedCard key={i} card={{ ...card, foil: false }} fresh={card.fresh} />
            ))}
          </ul>
        </OpenedResults>
      )}
      {fusion && <RecycleFusion name={fusion.name} rarity={fusion.rarity} fresh={fusion.fresh} onClose={() => setFusion(null)} />}
    </div>
  );
}
