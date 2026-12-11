import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { collectionRows, type CollectionFilter } from "../../../campaign/core/collection";
import { editionCompletion, eligibleCards } from "../../../campaign/core/eligibility";
import type { Rarity } from "../../../campaign/core/limitedPool";
import type { CampaignSave } from "../../../campaign/core/types";
import { boosterEditions } from "../../../campaign/persistence/limitedPools";
import { useCampaignStore } from "../../../campaign/store/campaignStore";
import { useLimitedPools } from "../../../campaign/useLimitedPools";
import { WildcardIcon } from "../home/WildcardIcon";
import "../home/campaignFonts";
import { CollectionCard } from "./CollectionCard";
import styles from "./Collection.module.css";

const RARITIES: readonly Rarity[] = ["common", "uncommon", "rare", "mythic", "special", "bonus"];
const WALLET = ["common", "uncommon", "rare", "mythic"] as const;
/** Cards drawn at a time: the pictures load as they appear, so a big edition never loads all at once. */
const PAGE = 60;

/**
 * The Coleção in the Arena's layout: a column on the left with the title, the tabs and the editions (each with its progress), and the cards
 * of the picked edition as a grid of pictures on the right, under the filters and the Wildcards held.
 */
export function CollectionScreen({ save }: { save: CampaignSave }) {
  const { t } = useTranslation("campaign");
  const { pools, failed } = useLimitedPools();
  const [edition, setEdition] = useState("");
  const [editionSearch, setEditionSearch] = useState("");
  const [filter, setFilter] = useState<CollectionFilter>({ ownership: "all", rarity: "all", text: "" });
  const [shown, setShown] = useState(PAGE);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const editions = useMemo(() => (pools ? boosterEditions(pools) : []), [pools]);
  const selected = edition || editions[0]?.code || "";
  const pool = pools?.[selected];
  const visibleEditions = useMemo(() => {
    const needle = editionSearch.trim().toLowerCase();
    return needle ? editions.filter((e) => e.name.toLowerCase().includes(needle) || e.code.toLowerCase().includes(needle)) : editions;
  }, [editions, editionSearch]);
  const progress = useMemo(() => {
    const out: Record<string, { owned: number; total: number }> = {};
    if (pools) for (const e of editions) {
      const p = pools[e.code];
      if (p) {
        const c = editionCompletion(eligibleCards(p), save.inventory);
        out[e.code] = { owned: c.owned, total: c.total };
      }
    }
    return out;
  }, [pools, editions, save.inventory]);
  const rows = useMemo(() => (pool ? collectionRows(pool, save.inventory, filter) : []), [pool, save.inventory, filter]);
  const current = progress[selected];
  const ownedCards = useMemo(() => Object.values(progress).reduce((sum, p) => sum + p.owned, 0), [progress]);

  function pick(code: string) {
    setEdition(code);
    setShown(PAGE);
  }
  function refine(next: CollectionFilter) {
    setFilter(next);
    setShown(PAGE);
  }
  async function buy(key: string, name: string): Promise<boolean> {
    const result = await useCampaignStore.getState().spendWildcard(save.id, key);
    setMessage(
      result.ok
        ? { tone: "ok", text: t("collection.wildcardBought", { name }) }
        : { tone: "error", text: t(`collection.wildcardRefusal.${result.reason}`) },
    );
    return result.ok;
  }

  const editionName = editions.find((e) => e.code === selected)?.name ?? "";

  return (
    <div className={styles.screen} data-testid="collection-screen">
      <div className={styles.shell}>
        <aside className={styles.side}>
          <nav className={styles.parts} aria-label={t("collection.parts")}>
            <span className={styles.partActive} aria-current="page">{t("collection.cards")}</span>
            <Link className={styles.part} to={`/campaign/${save.id}/recycle`}>{t("collection.recycle")}</Link>
          </nav>
          <h1 className={styles.title}>{t("collection.title")}</h1>
          <p className={styles.summary}>{t("collection.summary", { owned: ownedCards, editions: editions.length })}</p>
          <input
            className={styles.editionSearch}
            type="search"
            value={editionSearch}
            onChange={(e) => setEditionSearch(e.target.value)}
            placeholder={t("collection.editionSearch")}
            aria-label={t("collection.editionSearch")}
          />
          <ul className={styles.editions} aria-label={t("detail.boosters.edition")}>
            {visibleEditions.map((e) => {
              const p = progress[e.code];
              const pct = p && p.total > 0 ? Math.round((p.owned / p.total) * 100) : 0;
              return (
                <li key={e.code}>
                  <button
                    type="button"
                    className={e.code === selected ? styles.editionActive : styles.edition}
                    aria-pressed={e.code === selected}
                    onClick={() => pick(e.code)}
                  >
                    <span className={styles.editionName}>{e.name}</span>
                    <span className={styles.editionCode}>{e.code}</span>
                    <span className={styles.editionCount}>{p ? `${p.owned}/${p.total}` : ""}</span>
                    <span className={styles.bar} aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        <main className={styles.main}>
          <div className={styles.toolbar}>
            <div role="group" className={styles.wallet} aria-label={t("collection.wildcards")} data-testid="wildcard-wallet">
              {WALLET.map((tier) => (
                <span key={tier} className={save.wildcards[tier] > 0 ? styles.coin : styles.coinEmpty} title={t(`rarity.${tier}`)}>
                  <WildcardIcon rarity={tier} size={26} />
                  <span aria-label={`${t(`rarity.${tier}`)}: ${save.wildcards[tier]}`}>×{save.wildcards[tier]}</span>
                </span>
              ))}
            </div>
            <div className={styles.filters}>
              <input
                className={styles.field}
                type="search"
                value={filter.text}
                onChange={(e) => refine({ ...filter, text: e.target.value })}
                placeholder={t("collection.searchPlaceholder")}
                aria-label={t("collection.search")}
              />
              <select
                className={styles.field}
                aria-label={t("collection.show")}
                value={filter.ownership}
                onChange={(e) => refine({ ...filter, ownership: e.target.value as CollectionFilter["ownership"] })}
              >
                <option value="all">{t("collection.ownership.all")}</option>
                <option value="owned">{t("collection.ownership.owned")}</option>
                <option value="missing">{t("collection.ownership.missing")}</option>
              </select>
              <select
                className={styles.field}
                aria-label={t("collection.rarity")}
                value={filter.rarity}
                onChange={(e) => refine({ ...filter, rarity: e.target.value as CollectionFilter["rarity"] })}
              >
                <option value="all">{t("collection.allRarities")}</option>
                {RARITIES.map((r) => (
                  <option key={r} value={r}>{t(`rarity.${r}`)}</option>
                ))}
              </select>
            </div>
          </div>
          {message && (
            <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? styles.error : styles.ok}>
              {message.text}
            </p>
          )}
          {failed ? (
            <p className={styles.error}>{t("detail.boosters.loadError")}</p>
          ) : !pools ? (
            <p className={styles.note}>{t("detail.boosters.loading")}</p>
          ) : (
            <>
              <div className={styles.resultHead}>
                <h2>{editionName}</h2>
                {current && <span>{t("detail.boosters.completion", { owned: current.owned, total: current.total })}</span>}
              </div>
              {rows.length === 0 ? (
                <p className={styles.note}>{t("collection.empty")}</p>
              ) : (
                <>
                  <ul className={styles.grid}>
                    {rows.slice(0, shown).map((row) => (
                      <CollectionCard key={row.key} row={row} wildcards={save.wildcards} onBuy={(r) => buy(r.key, r.name)} />
                    ))}
                  </ul>
                  {rows.length > shown && (
                    <button type="button" className={styles.more} onClick={() => setShown((n) => n + PAGE)}>
                      {t("collection.more", { count: rows.length - shown })}
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
