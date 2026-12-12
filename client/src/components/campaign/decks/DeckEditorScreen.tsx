import { useEffect, useMemo, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { BASIC_LAND_NAMES, DECK_FORMAT_RULES, MAX_DECK_NAME_LENGTH, SIDEBOARD_MAX_SIZE } from "../../../campaign/config/campaignConfig";
import { buildCatalog, ownedCards } from "../../../campaign/core/collection";
import {
  addCard,
  basicsCount,
  deckIssues,
  mainSize,
  moveCard,
  ownedCopies,
  removeCard,
  setBasics,
  sideSize,
  suggestBasics,
  type AddRefusal,
  type BasicLandName,
  type CampaignDeck,
  type CardCatalog,
  type DeckCardFacts,
  type DeckIssue,
  type DeckZone,
} from "../../../campaign/core/deck";
import { EMPTY_DECK_FILTER, filterDeckCards, type CardFactsOf, type DeckCardFilter } from "../../../campaign/core/deckFilter";
import type { CampaignSave } from "../../../campaign/core/types";
import { loadCardFacts, loadFilterFacts, type CardFactsLookup } from "../../../campaign/persistence/cardFacts";
import { useCampaignStore } from "../../../campaign/store/campaignStore";
import type { LimitedSetPool } from "../../../campaign/core/limitedPool";
import "../home/campaignFonts";
import { DeckCardFilters } from "./DeckCardFilters";
import { DeckCover } from "./DeckCover";
import styles from "./Decks.module.css";

/**
 * The deck builder in the Arena's layout: a command bar (name, size meter, status, save), your cards as a grid of pictures on the left,
 * and the deck on the right (main deck, basic lands, sideboard). Cards come only from the campaign's collection; edits stay in a draft
 * until saved.
 */
export function DeckEditorScreen({ save, stored, pools }: { save: CampaignSave; stored: CampaignDeck; pools: Readonly<Record<string, LimitedSetPool>> }) {
  const { t } = useTranslation("campaign");
  const [filter, setFilter] = useState<DeckCardFilter>(EMPTY_DECK_FILTER);
  const [filterFacts, setFilterFacts] = useState<CardFactsOf | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [facts, setFacts] = useState<CardFactsLookup | null | undefined>(undefined);
  const [draft, setDraftState] = useState<CampaignDeck>(stored);
  const [suggestion, setSuggestion] = useState<Record<BasicLandName, number> | null>(null);
  // The latest draft, readable synchronously so quick repeated clicks stack up.
  const draftRef = useRef<CampaignDeck>(stored);

  const setDraft = (next: CampaignDeck) => {
    draftRef.current = next;
    setDraftState(next);
  };

  useEffect(() => {
    let cancelled = false;
    void loadCardFacts().then(
      // A function stored in state must be wrapped, or React would call it as an updater.
      (lookup) => !cancelled && setFacts(() => lookup),
      () => !cancelled && setFacts(null),
    );
    void loadFilterFacts().then(
      (lookup) => !cancelled && setFilterFacts(() => lookup),
      () => !cancelled && setFilterFacts(null),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const deck = draft;
  const dirty = JSON.stringify(deck) !== JSON.stringify(stored);
  const catalog: CardCatalog = useMemo(() => buildCatalog(pools), [pools]);
  const owned = useMemo(() => ownedCards(save.inventory, catalog), [save.inventory, catalog]);
  const issues = useMemo(() => deckIssues(deck, save.inventory, catalog), [save.inventory, deck, catalog]);

  const edit = (next: CampaignDeck) => {
    setNotice(null);
    setSuggestion(null);
    setDraft(next);
  };
  const withDraft = (change: (deck: CampaignDeck) => CampaignDeck) => edit(change(draftRef.current));
  const add = (zone: DeckZone, key: string) => {
    const result = addCard(draftRef.current, zone, key, save.inventory, catalog);
    if (result.ok) edit(result.deck);
    else setNotice(t(`deck.refusal.${result.reason satisfies AddRefusal}`));
  };
  const suggest = () => {
    if (!facts) return;
    const current = draftRef.current;
    const cards: (DeckCardFacts & { copies: number })[] = [];
    for (const [key, copies] of Object.entries(current.main)) {
      const card = catalog[key];
      const info = card ? facts(card.name) : null;
      if (info) cards.push({ ...info, copies });
    }
    setSuggestion(suggestBasics(cards, DECK_FORMAT_RULES[current.format].deckSize));
  };
  const saveDraft = async () => {
    const ok = await useCampaignStore.getState().saveDeck(save.id, draftRef.current);
    setNotice(ok ? null : t("deck.saveError"));
  };

  const visible = useMemo(
    () => filterDeckCards(owned, filter, filterFacts ?? null, (c) => ownedCopies(save.inventory, c.key) - (deck.main[c.key] ?? 0) - (deck.side[c.key] ?? 0)),
    [owned, filter, filterFacts, save.inventory, deck.main, deck.side],
  );
  const nameOf = (key: string) => catalog[key]?.name ?? key;
  const sortedKeys = (zone: Readonly<Record<string, number>>) => Object.keys(zone).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const target = DECK_FORMAT_RULES[deck.format].deckSize;
  const size = mainSize(deck);
  const cannotSave = !dirty || deck.name.trim() === "";

  return (
    <div className={styles.screen} data-testid="deck-editor">
      <div className={styles.editorShell}>
        <div className={styles.commandBar}>
          <input
            className={styles.nameInput}
            value={deck.name}
            aria-label={t("deck.name")}
            onChange={(e) => withDraft((d) => ({ ...d, name: e.target.value.slice(0, MAX_DECK_NAME_LENGTH) }))}
          />
          <div className={styles.barMeter}>
            <span>
              {t(`deck.formats.${deck.format}`)} · {t("deck.mainCount", { count: size, size: target })} · {t("deck.sideCount", { count: sideSize(deck), max: SIDEBOARD_MAX_SIZE })}
            </span>
            <span className={styles.meter} aria-hidden="true"><span style={{ width: `${Math.min(100, (size / target) * 100)}%` }} /></span>
          </div>
          <span className={styles.chip} data-ok={issues.length === 0}>{issues.length === 0 ? t("deck.ready") : t("deck.problems", { count: issues.length })}</span>
          <div className={styles.barActions}>
            <button type="button" className={styles.primary} onClick={() => void saveDraft()} disabled={cannotSave}>{t("deck.save")}</button>
            <button type="button" className={styles.secondary} onClick={() => edit(stored)} disabled={!dirty}>{t("deck.discard")}</button>
          </div>
        </div>
        {dirty && <p className={styles.note}>{t("deck.unsaved")}</p>}
        {issues.length > 0 && (
          <ul className={styles.issues} aria-label={t("deck.issuesLabel")}>
            {issues.map((issue, i) => (
              <li key={i}>{describeIssue(issue, nameOf, t)}</li>
            ))}
          </ul>
        )}
        {notice && <p role="alert" className={styles.error}>{notice}</p>}

        <div className={styles.editor}>
          <section className={styles.cardsPanel}>
            <h2 className={styles.panelTitle}>{t("deck.yourCards")}</h2>
            <DeckCardFilters filter={filter} onChange={setFilter} hasCardData={!!filterFacts} shown={visible.length} total={owned.length} />
            {visible.length === 0 ? (
              <p className={styles.note}>{t("deck.noCards")}</p>
            ) : (
              <ul className={styles.cardGrid}>
                {visible.map((card) => {
                  const free = ownedCopies(save.inventory, card.key) - (deck.main[card.key] ?? 0) - (deck.side[card.key] ?? 0);
                  return (
                    <li key={card.key} className={styles.cardTile} data-rarity={card.rarity} data-spent={free <= 0}>
                      <DeckCover name={card.name} className={styles.cardArt} />
                      <span className={styles.cardName}>{card.name}</span>
                      <span className={styles.cardFree}>×{free}</span>
                      <span className={styles.cardButtons}>
                        <button type="button" onClick={() => add("main", card.key)} className={styles.primary}>{t("deck.addMain")}</button>
                        <button type="button" onClick={() => add("side", card.key)} className={styles.secondary}>{t("deck.addSide")}</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className={styles.deckColumn}>
            <ZoneList
              title={t("deck.main")}
              zone="main"
              deck={deck}
              keys={sortedKeys(deck.main)}
              nameOf={nameOf}
              onRemove={(key) => withDraft((d) => removeCard(d, "main", key))}
              onMove={(key) => withDraft((d) => moveCard(d, "main", "side", key))}
            />
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>{t("deck.basics", { count: basicsCount(deck) })}</h2>
                <button type="button" onClick={suggest} disabled={!facts} title={facts === null ? t("deck.suggestUnavailable") : undefined} className={styles.secondary}>
                  {t("deck.suggest")}
                </button>
              </div>
              {suggestion && (
                <div className={styles.suggestion}>
                  <p>{t("deck.suggestSummary")}</p>
                  <ul>
                    {BASIC_LAND_NAMES.map((land) => (
                      <li key={land}>
                        {t(`deck.land.${land}`)}: {deck.basics[land]} → {suggestion[land]}
                      </li>
                    ))}
                  </ul>
                  <div className={styles.rowActions}>
                    <button type="button" onClick={() => withDraft((d) => setBasics(d, suggestion))} className={styles.primary}>{t("deck.suggestApply")}</button>
                    <button type="button" onClick={() => setSuggestion(null)} className={styles.secondary}>{t("deck.suggestCancel")}</button>
                  </div>
                </div>
              )}
              <ul className={styles.basics}>
                {BASIC_LAND_NAMES.map((land) => (
                  <li key={land}>
                    <span>{t(`deck.land.${land}`)}</span>
                    <span className={styles.stepper}>
                      <button type="button" aria-label={t("deck.lessOf", { name: t(`deck.land.${land}`) })} onClick={() => withDraft((d) => setBasics(d, { ...d.basics, [land]: Math.max(0, d.basics[land] - 1) }))}>−</button>
                      <span>{deck.basics[land]}</span>
                      <button type="button" aria-label={t("deck.moreOf", { name: t(`deck.land.${land}`) })} onClick={() => withDraft((d) => setBasics(d, { ...d.basics, [land]: d.basics[land] + 1 }))}>+</button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <ZoneList
              title={t("deck.side")}
              zone="side"
              deck={deck}
              keys={sortedKeys(deck.side)}
              nameOf={nameOf}
              onRemove={(key) => withDraft((d) => removeCard(d, "side", key))}
              onMove={(key) => withDraft((d) => moveCard(d, "side", "main", key))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function ZoneList({
  title, zone, deck, keys, nameOf, onRemove, onMove,
}: {
  title: string;
  zone: DeckZone;
  deck: CampaignDeck;
  keys: string[];
  nameOf: (key: string) => string;
  onRemove: (key: string) => void;
  onMove: (key: string) => void;
}) {
  const { t } = useTranslation("campaign");
  return (
    <section className={styles.panel}>
      <h2 className={styles.panelTitle}>{title}</h2>
      {keys.length === 0 ? (
        <p className={styles.note}>{t("deck.zoneEmpty")}</p>
      ) : (
        <ul className={styles.zoneList}>
          {keys.map((key) => (
            <li key={key}>
              <DeckCover name={nameOf(key)} className={styles.rowArt} />
              <span className={styles.rowCount}>{deck[zone][key]}×</span>
              <span className={styles.rowName}>{nameOf(key)}</span>
              <button type="button" onClick={() => onMove(key)} className={styles.secondary}>
                {zone === "main" ? t("deck.toSide") : t("deck.toMain")}
              </button>
              <button type="button" aria-label={t("deck.removeOne", { name: nameOf(key) })} onClick={() => onRemove(key)} className={styles.danger}>
                −
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function describeIssue(issue: DeckIssue, nameOf: (key: string) => string, t: TFunction<"campaign">): string {
  switch (issue.kind) {
    case "unknown-card":
      return t("deck.issue.unknownCard", { name: issue.key });
    case "not-owned":
      return t("deck.issue.notOwned", { name: nameOf(issue.key), used: issue.used, owned: issue.owned });
    case "copy-limit":
      return t("deck.issue.copyLimit", { name: issue.name, count: issue.copies });
    case "sideboard-too-big":
      return t("deck.issue.sideboardTooBig", { count: issue.size, max: SIDEBOARD_MAX_SIZE });
    case "wrong-size":
      return t("deck.issue.wrongSize", { count: issue.size, size: issue.expected });
    case "mixed-editions":
      return t("deck.issue.mixedEditions", { editions: issue.editions.join(", ") });
  }
}
