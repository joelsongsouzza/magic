import { useEffect, useMemo, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { BASIC_LAND_NAMES, DECK_FORMAT_RULES, MAX_DECK_NAME_LENGTH, SIDEBOARD_MAX_SIZE } from "../../../campaign/config/campaignConfig";
import type { SourcePrinting } from "../../../hooks/useCardImage";
import { RichLabel } from "../../mana/RichLabel";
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
import { DeckOrganizer } from "./DeckOrganizer";
import { printingOfKey } from "./coverName";
import { deckColumns, placeCards, organizationOf, pruneOrganization } from "../../../campaign/core/deckOrganization";
import organizerStyles from "./Organizer.module.css";
import { useCardPicture } from "../collection/useCardPicture";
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
  // Which part of the deck the card-list arrows change: the main deck or the sideboard.
  const [target, setTarget] = useState<DeckZone>("main");
  // The two tabs of the editor: building (add and remove copies) and organizing (columns, views, cover).
  const [tab, setTab] = useState<"build" | "organize">("build");
  // The card under the pointer in the deck lists, shown large on the left of the screen.
  const [preview, setPreview] = useState<{ name: string; printing: SourcePrinting; side: "left" | "right" } | null>(null);
  // Where the pointer last was, so the large picture can sit on the opposite half of the screen and never cover the card being hovered.
  const pointerXRef = useRef(0);
  useEffect(() => {
    const track = (event: PointerEvent) => { pointerXRef.current = event.clientX; };
    window.addEventListener("pointermove", track, { passive: true });
    return () => window.removeEventListener("pointermove", track);
  }, []);
  const [zoomedName, setZoomedName] = useState<{ name: string; printing: SourcePrinting } | null>(null);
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
  const ownedEditions = useMemo(
    () => [...new Set(owned.map((c) => c.setCode))].sort().map((code) => ({ code, name: pools[code]?.name ?? code })),
    [owned, pools],
  );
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
  /**
   * Adds one copy of each owned card to the main deck through the deck rules and puts the ones added in a column
   * (the organization is metadata: the rules never see it); a null column keeps where each card already is. The first refusal, if any, is reported.
   */
  const addCards = (keys: string[], categoryId: string | null) => {
    let current = draftRef.current;
    const added: string[] = [];
    let refusal: AddRefusal | null = null;
    for (const key of keys) {
      const result = addCard(current, "main", key, save.inventory, catalog);
      if (result.ok) {
        current = result.deck;
        added.push(key);
      } else refusal ??= result.reason;
    }
    if (added.length > 0) edit(categoryId === null ? current : { ...current, organization: placeCards(organizationOf(current), added, categoryId) });
    else setNotice(null);
    if (refusal) setNotice(t(`deck.refusal.${refusal satisfies AddRefusal}`));
  };
  const saveDraft = async () => {
    // Drop organization entries for cards the deck no longer holds, so the stored organization stays tidy.
    const tidy = pruneOrganization(draftRef.current);
    if (tidy !== draftRef.current) setDraft(tidy);
    const ok = await useCampaignStore.getState().saveDeck(save.id, tidy);
    setNotice(ok ? null : t("deck.saveError"));
  };

  const visible = useMemo(
    () => filterDeckCards(owned, filter, filterFacts ?? null, (c) => ownedCopies(save.inventory, c.key) - (deck.main[c.key] ?? 0) - (deck.side[c.key] ?? 0)),
    [owned, filter, filterFacts, save.inventory, deck.main, deck.side],
  );
  const nameOf = (key: string) => catalog[key]?.name ?? key;
  // The deck lists go by mana value (cheapest first), then by name; a card with no card data yet goes last.
  const manaValueOf = (key: string) => filterFacts?.(nameOf(key))?.manaValue ?? Number.POSITIVE_INFINITY;
  const compareCards = (a: string, b: string) => manaValueOf(a) - manaValueOf(b) || nameOf(a).localeCompare(nameOf(b));
  const manaCostOf = (key: string) => filterFacts?.(nameOf(key))?.manaCost ?? "";
  const previewKey = (key: string | null) => {
    const card = key ? catalog[key] : undefined;
    // Pointer in the left half of the screen → picture on the right edge, and the other way around.
    const side = pointerXRef.current < window.innerWidth / 2 ? "right" : "left";
    setPreview(card ? { name: card.name, printing: printingOfKey(card), side } : null);
  };
  const deckSize = DECK_FORMAT_RULES[deck.format].deckSize;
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
              {t(`deck.formats.${deck.format}`)} · {t("deck.mainCount", { count: size, size: deckSize })} · {t("deck.sideCount", { count: sideSize(deck), max: SIDEBOARD_MAX_SIZE })}
            </span>
            <span className={styles.meter} aria-hidden="true"><span style={{ width: `${Math.min(100, (size / deckSize) * 100)}%` }} /></span>
          </div>
          <span className={styles.chip} data-ok={issues.length === 0}>{issues.length === 0 ? t("deck.ready") : t("deck.problems", { count: issues.length })}</span>
          <div className={styles.barActions}>
            <button
              type="button"
              className={styles.secondary}
              data-testid="deck-target-toggle"
              aria-label={`${t("deck.targetLabel")}: ${t(target === "main" ? "deck.addMain" : "deck.addSide")}. ${t("deck.targetSwitch")}`}
              onClick={() => setTarget((z) => (z === "main" ? "side" : "main"))}
            >
              {t(target === "main" ? "deck.addMain" : "deck.addSide")}
            </button>
            <button type="button" className={styles.primary} onClick={() => void saveDraft()} disabled={cannotSave}>{t("deck.save")}</button>
            <button type="button" className={styles.secondary} onClick={() => edit(stored)} disabled={!dirty}>{t("deck.discard")}</button>
          </div>
        </div>
        <div className={organizerStyles.tabs} role="tablist" aria-label={t("deck.organize.tabsLabel")}>
          {(["build", "organize"] as const).map((id) => (
            <button key={id} type="button" role="tab" id={`deck-tab-${id}`} aria-selected={tab === id} aria-controls="deck-tab-panel" onClick={() => setTab(id)}>
              {t(`deck.organize.tabs.${id}`)}
            </button>
          ))}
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

        {tab === "organize" && (
          <div id="deck-tab-panel" role="tabpanel" aria-labelledby="deck-tab-organize">
            <DeckOrganizer
              deck={deck}
              catalog={catalog}
              inventory={save.inventory}
              owned={owned}
              factsOf={filterFacts}
              filter={filter}
              onFilterChange={setFilter}
              ownedEditions={ownedEditions}
              onEdit={(change) => withDraft(change)}
              onAddCards={addCards}
              onZoom={(key) => catalog[key] && setZoomedName({ name: catalog[key].name, printing: printingOfKey(catalog[key]) })}
              onPreview={previewKey}
              onToggleSide={(key, from) => withDraft((d) => moveCard(d, from, from === "main" ? "side" : "main", key))}
            />
          </div>
        )}
        {tab === "build" && <div id="deck-tab-panel" role="tabpanel" aria-labelledby="deck-tab-build" className={styles.editor}>
          <section className={styles.cardsPanel}>
            <h2 className={styles.panelTitle}>{t("deck.yourCards")}</h2>
            <DeckCardFilters filter={filter} onChange={setFilter} hasCardData={!!filterFacts} shown={visible.length} total={owned.length} editions={ownedEditions} />
            {visible.length === 0 ? (
              <p className={styles.note}>{t("deck.noCards")}</p>
            ) : (
              <ul className={styles.cardGrid}>
                {visible.map((card) => {
                  const free = ownedCopies(save.inventory, card.key) - (deck.main[card.key] ?? 0) - (deck.side[card.key] ?? 0);
                  const inZone = deck[target][card.key] ?? 0;
                  return (
                    <li key={card.key} className={styles.cardTile} data-rarity={card.rarity} data-spent={free <= 0}>
                      <CardPicture name={card.name} printing={printingOfKey(card)} label={t("deck.zoomCard", { name: card.name })} onZoom={() => setZoomedName({ name: card.name, printing: printingOfKey(card) })} />
                      <span className={styles.cardName}>{card.name}</span>
                      <span className={styles.cardFree}>×{free}</span>
                      <span className={styles.cardButtons}>
                        <button type="button" aria-label={t("deck.removeCopy", { name: card.name })} onClick={() => withDraft((d) => removeCard(d, target, card.key))} disabled={inZone <= 0} className={styles.secondary}>▼</button>
                        <span className={styles.cardCount} data-testid="card-zone-count">{t(target === "main" ? "deck.inMain" : "deck.inSide", { count: inZone })}</span>
                        <button type="button" aria-label={t("deck.addCopy", { name: card.name })} onClick={() => add(target, card.key)} className={styles.primary}>▲</button>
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
              compareCards={compareCards}
              nameOf={nameOf}
              manaCostOf={manaCostOf}
              onPreview={previewKey}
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
              compareCards={compareCards}
              nameOf={nameOf}
              manaCostOf={manaCostOf}
              onPreview={previewKey}
              onRemove={(key) => withDraft((d) => removeCard(d, "side", key))}
              onMove={(key) => withDraft((d) => moveCard(d, "side", "main", key))}
            />
          </div>
        </div>}
      </div>
      {preview && <HoverPreview name={preview.name} printing={preview.printing} side={preview.side} />}
      {zoomedName && <CardZoom name={zoomedName.name} printing={zoomedName.printing} onClose={() => setZoomedName(null)} />}
    </div>
  );
}

/** A card's whole picture as a button that opens it large; a text frame stands in while the picture loads. */
function CardPicture({ name, printing, label, onZoom }: { name: string; printing: SourcePrinting; label: string; onZoom: () => void }) {
  const url = useCardPicture(name, printing);
  return (
    <button type="button" className={styles.cardPicture} onClick={onZoom} aria-label={label}>
      {url ? <img src={url} alt={name} loading="lazy" draggable={false} /> : <span className={styles.cardFrame}>{name}</span>}
    </button>
  );
}

/** The card under the pointer in the deck lists, large on the edge of the screen away from the pointer; it never takes the pointer. */
function HoverPreview({ name, printing, side }: { name: string; printing: SourcePrinting; side: "left" | "right" }) {
  const url = useCardPicture(name, printing);
  return (
    <div
      className={side === "right" ? `${styles.hoverPreview} ${styles.hoverPreviewRight}` : styles.hoverPreview}
      aria-hidden="true"
      data-testid="deck-hover-preview"
      data-side={side}
    >
      {url ? <img src={url} alt="" draggable={false} /> : <span className={styles.cardFrame}>{name}</span>}
    </div>
  );
}

/** The card large over the page; a click outside it, its close button or Escape closes it. */
function CardZoom({ name, printing, onClose }: { name: string; printing: SourcePrinting; onClose: () => void }) {
  const { t } = useTranslation("campaign");
  const url = useCardPicture(name, printing);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={styles.zoom} role="dialog" aria-modal="true" aria-label={name} onClick={onClose}>
      <div className={styles.zoomBody} onClick={(event) => event.stopPropagation()}>
        <div className={styles.zoomPicture}>
          {url ? <img src={url} alt={name} draggable={false} /> : <span className={styles.cardFrame}>{name}</span>}
        </div>
        <button type="button" className={styles.secondary} onClick={onClose}>{t("collection.close")}</button>
      </div>
    </div>
  );
}

function ZoneList({
  title, zone, deck, compareCards, nameOf, manaCostOf, onPreview, onRemove, onMove,
}: {
  title: string;
  zone: DeckZone;
  deck: CampaignDeck;
  compareCards: (a: string, b: string) => number;
  nameOf: (key: string) => string;
  /** The card's mana cost in brace notation (`{1}{G}`), or an empty string when unknown or free. */
  manaCostOf: (key: string) => string;
  onPreview: (key: string | null) => void;
  onRemove: (key: string) => void;
  onMove: (key: string) => void;
}) {
  const { t } = useTranslation("campaign");
  const grouped = zone === "main" && organizationOf(deck).categories.length > 0;
  const groups = grouped
    ? deckColumns(deck, compareCards)
    : [{ id: zone, name: null, keys: Object.keys(deck[zone]).sort(compareCards), copies: 0 }];
  return (
    <section className={styles.panel}>
      <h2 className={styles.panelTitle}>{title}</h2>
      {Object.keys(deck[zone]).length === 0 && <p className={styles.note}>{t("deck.zoneEmpty")}</p>}
      {groups.map((group) => (
        <div key={group.id}>
          {grouped && <h3 className={styles.zoneHeading}>{group.name ?? t("deck.organize.unsorted")} ({group.copies})</h3>}
          <ul className={styles.zoneList}>
            {group.keys.map((key) => (
              <li key={key} onMouseEnter={() => onPreview(key)} onMouseLeave={() => onPreview(null)}>
                <DeckCover name={nameOf(key)} className={styles.rowArt} />
                <span className={styles.rowCount}>{deck[zone][key]}×</span>
                <span className={styles.rowName}>{nameOf(key)}</span>
                <RichLabel text={manaCostOf(key)} size="xs" className={styles.rowCost} />
                <button
                  type="button"
                  onClick={() => { onPreview(null); onMove(key); }}
                  className={`${styles.secondary} ${styles.iconButton}`}
                  aria-label={`${zone === "main" ? t("deck.toSide") : t("deck.toMain")}: ${nameOf(key)}`}
                  title={zone === "main" ? t("deck.toSide") : t("deck.toMain")}
                >
                  <MoveIcon up={zone === "side"} />
                </button>
                <button type="button" aria-label={t("deck.removeOne", { name: nameOf(key) })} onClick={() => { onPreview(null); onRemove(key); }} className={styles.danger}>
                  −
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** An arrow into a tray (to the sideboard) or out of it (back to the main deck). */
function MoveIcon({ up }: { up: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 15v4h16v-4" />
      {up ? <path d="M12 16V4M7 9l5-5 5 5" /> : <path d="M12 4v12M7 11l5 5 5-5" />}
    </svg>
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
