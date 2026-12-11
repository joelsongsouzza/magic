import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { DECK_FORMAT_RULES, DEFAULT_DECK_FORMAT } from "../../../campaign/config/campaignConfig";
import { buildCatalog } from "../../../campaign/core/collection";
import { deckIssues, mainSize, type CampaignDeck, type DeckFormat } from "../../../campaign/core/deck";
import type { CampaignSave } from "../../../campaign/core/types";
import { useCampaignStore } from "../../../campaign/store/campaignStore";
import { useLimitedPools } from "../../../campaign/useLimitedPools";
import "../home/campaignFonts";
import { DeckCover } from "./DeckCover";
import styles from "./Decks.module.css";

/** The decks of one campaign as cards: cover, name, format, size and whether it can play; a tile to start a new one. */
export function DecksScreen({ save }: { save: CampaignSave }) {
  const { t } = useTranslation("campaign");
  const navigate = useNavigate();
  const { pools } = useLimitedPools();
  const catalog = useMemo(() => (pools ? buildCatalog(pools) : null), [pools]);
  const [name, setName] = useState("");
  const [format, setFormat] = useState<DeckFormat>(DEFAULT_DECK_FORMAT);
  const [error, setError] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  async function create() {
    setError(false);
    const deck = await useCampaignStore.getState().createDeck(save.id, name, format);
    if (!deck) {
      setError(true);
      return;
    }
    setName("");
    navigate(`/campaign/${save.id}/decks/${deck.id}`);
  }

  /** The card whose art stands for the deck: the first of the main deck by name. */
  function coverOf(deck: CampaignDeck): string | null {
    if (!catalog) return null;
    const names = Object.keys(deck.main).map((key) => catalog[key]?.name).filter((n): n is string => Boolean(n));
    return names.sort((a, b) => a.localeCompare(b))[0] ?? null;
  }

  return (
    <div className={styles.screen} data-testid="decks-screen">
      <div className={styles.listShell}>
        <h1 className={styles.title}>{t("deck.heading")}</h1>
        <p className={styles.summary}>{save.decks.length === 0 ? t("deck.none") : t("deck.listSummary", { count: save.decks.length })}</p>
        <ul className={styles.deckGrid}>
          {save.decks.map((deck) => {
            const size = mainSize(deck);
            const target = DECK_FORMAT_RULES[deck.format].deckSize;
            const problems = catalog ? deckIssues(deck, save.inventory, catalog).length : null;
            const ready = problems === 0;
            return (
              <li key={deck.id} className={styles.deck} data-ready={ready}>
                <div className={styles.deckArt}>
                  <DeckCover name={coverOf(deck)} className={styles.deckCover} />
                  <h2 className={styles.deckName}>{deck.name}</h2>
                </div>
                <div className={styles.deckInfo}>
                  <p className={styles.deckStatus}>
                    <span className={styles.dot} aria-hidden="true" />
                    {t(`deck.formats.${deck.format}`)} · {t("deck.cardsCount", { count: size })} ·{" "}
                    {problems === null ? t("detail.boosters.loading") : ready ? t("deck.ready") : t("deck.problems", { count: problems })}
                  </p>
                  <span className={styles.meter} aria-hidden="true"><span style={{ width: `${Math.min(100, (size / target) * 100)}%` }} /></span>
                </div>
                {confirming === deck.id ? (
                  <div className={styles.confirm}>
                    <p>{t("deck.deleteConfirm", { name: deck.name })}</p>
                    <div className={styles.rowActions}>
                      <button type="button" className={styles.danger} onClick={() => { setConfirming(null); void useCampaignStore.getState().removeDeck(save.id, deck.id); }}>
                        {t("actions.delete")}
                      </button>
                      <button type="button" className={styles.secondary} onClick={() => setConfirming(null)}>{t("deck.cancel")}</button>
                    </div>
                  </div>
                ) : (
                  <div className={styles.rowActions}>
                    <button type="button" className={styles.primary} onClick={() => navigate(`/campaign/${save.id}/decks/${deck.id}`)} aria-label={t("deck.editNamed", { name: deck.name })}>
                      {t("deck.edit")}
                    </button>
                    <button type="button" className={styles.secondary} onClick={() => setConfirming(deck.id)} aria-label={t("deck.deleteNamed", { name: deck.name })}>
                      {t("actions.delete")}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
          <li className={styles.newDeck}>
            <form onSubmit={(e) => { e.preventDefault(); void create(); }}>
              <span className={styles.newLabel}>{t("deck.newDeck")}</span>
              <input
                className={styles.field}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                aria-label={t("deck.newName")}
                placeholder={t("deck.newName")}
              />
              <select className={styles.field} value={format} onChange={(e) => setFormat(e.target.value as DeckFormat)} aria-label={t("deck.format")}>
                {(Object.keys(DECK_FORMAT_RULES) as DeckFormat[]).map((f) => (
                  <option key={f} value={f}>
                    {t(`deck.formats.${f}`)} ({t("deck.cardsCount", { count: DECK_FORMAT_RULES[f].deckSize })})
                  </option>
                ))}
              </select>
              <button type="submit" className={styles.primary}>{t("deck.create")}</button>
              {error && <p role="alert" className={styles.error}>{t("deck.createError")}</p>}
            </form>
          </li>
        </ul>
      </div>
    </div>
  );
}
