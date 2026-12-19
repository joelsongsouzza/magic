import type { EditionOption } from "./EditionPicker";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { OwnedCard } from "../../../campaign/core/collection";
import { ownedCopies, removeCard, type CampaignDeck, type CardCatalog } from "../../../campaign/core/deck";
import { compareCards, filterDeckCards, SORT_KEYS, type CardFactsOf, type DeckCardFilter, type SortDirection, type SortKey } from "../../../campaign/core/deckFilter";
import {
  addCategory,
  CATEGORY_PRESETS,
  DECK_VIEWS,
  deckColumns,
  deleteCategory,
  editOrganization,
  MAX_CATEGORIES,
  moveCategory,
  nudgeCard,
  organizationOf,
  placeCards,
  promoteUnsorted,
  renameCategory,
  setCover,
  setView,
  sortCategories,
  UNSORTED_ID,
  type DeckOrganization,
  type DeckView,
} from "../../../campaign/core/deckOrganization";
import { deckStats, totalManaValue } from "../../../campaign/core/deckStats";
import type { Inventory } from "../../../campaign/core/inventory";
import { DeckCardFilters } from "./DeckCardFilters";
import { DeckCover } from "./DeckCover";
import { printingOfKey } from "./coverName";
import { OrganizerColumn } from "./OrganizerColumn";
import { CardTile, ListRow, StatsPanel, type EntryProps } from "./OrganizerParts";
import { useBoardDrag } from "./useBoardDrag";
import { useCardPicture } from "../collection/useCardPicture";
import styles from "./Organizer.module.css";

interface Props {
  deck: CampaignDeck;
  catalog: CardCatalog;
  inventory: Inventory;
  owned: readonly OwnedCard[];
  factsOf: CardFactsOf | null | undefined;
  filter: DeckCardFilter;
  onFilterChange: (filter: DeckCardFilter) => void;
  ownedEditions: readonly EditionOption[];
  /** Applies a change to the deck draft (organization edits and copy changes alike). */
  onEdit: (change: (deck: CampaignDeck) => CampaignDeck) => void;
  /** Adds copies of owned cards to the main deck through the deck rules, and places the ones added in a column (`null` leaves each card where it is). */
  onAddCards: (keys: string[], categoryId: string | null) => void;
  onZoom: (key: string) => void;
  onPreview: (key: string | null) => void;
  /** Moves one copy of a card between main deck and sideboard through the deck rules. */
  onToggleSide: (key: string, from: "main" | "side") => void;
}

/**
 * The "Organização" tab: the main deck as columns the player names and fills freely (drag, menus or keyboard),
 * or as a list; a side panel to search owned cards and add them straight to a column; the deck's cover
 * and its stats. Everything here edits only the deck's organization — copy counts change through the same deck
 * rules as the build tab.
 */
export function DeckOrganizer(props: Props) {
  const { t } = useTranslation("campaign");
  const { deck, catalog, inventory, owned, factsOf, onEdit } = props;
  const org = organizationOf(deck);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(true);
  const [addTarget, setAddTarget] = useState(UNSORTED_ID);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const nameOf = (key: string) => catalog[key]?.name ?? key;
  /** Orders two printing keys by the chosen sort key, from the card data (cards without it, like power on a spell, go last). */
  const compareKeys = (key: SortKey, direction: SortDirection) => (a: string, b: string) => {
    const left = catalog[a];
    const right = catalog[b];
    if (!left || !right) return nameOf(a).localeCompare(nameOf(b));
    return compareCards(left, factsOf?.(left.name) ?? null, right, factsOf?.(right.name) ?? null, key, direction);
  };
  const columns = useMemo(() => deckColumns(deck, compareKeys(sortKey, sortDirection)), [deck, catalog, factsOf, sortKey, sortDirection]); // eslint-disable-line react-hooks/exhaustive-deps
  const categories = org.categories.map((c) => ({ id: c.id, name: c.name }));
  const edit = (change: (org: DeckOrganization) => DeckOrganization) => onEdit((d) => editOrganization(d, change));
  const costOf = (key: string) => factsOf?.(nameOf(key))?.manaCost ?? "";
  const stats = useMemo(() => deckStats(deck, catalog, factsOf ?? null), [deck, catalog, factsOf]);

  const move = (keys: readonly string[], categoryId: string, index?: number) => {
    edit((o) => placeCards(o, keys, categoryId, index));
    const target = categoryId === UNSORTED_ID ? t("deck.organize.unsorted") : (org.categories.find((c) => c.id === categoryId)?.name ?? "");
    setAnnouncement(t("deck.organize.moved", { count: keys.length, name: keys.length === 1 ? nameOf(keys[0]) : "", category: target }));
  };

  const { drag, tileProps } = useBoardDrag({
    keysFor: (key) => (selected.has(key) ? [...selected] : [key]),
    onDrop: (keys, categoryId, index) => move(keys, categoryId, index),
  });

  const toggleSelected = (key: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** Changes the sort and reorders the cards of every category right away. */
  const applySort = (key: SortKey, direction: SortDirection) => {
    setSortKey(key);
    setSortDirection(direction);
    edit((o) => sortCategories(o, compareKeys(key, direction), null));
    setAnnouncement(t("deck.organize.sorted", { by: t(`deck.organize.sortKeys.${key}`) }));
  };

  const createCategory = (rawName: string): boolean => {
    const id = crypto.randomUUID();
    if (!addCategory(org, id, rawName)) return false;
    edit((o) => addCategory(o, id, rawName) ?? o);
    return true;
  };
  const submitNew = () => {
    const ok = createCategory(newName);
    setNameError(!ok);
    if (ok) setNewName("");
  };
  const addPresets = () => {
    let current = organizationOf(deck);
    const ids: [string, string][] = [];
    for (const preset of CATEGORY_PRESETS) {
      const name = t(`deck.organize.presets.${preset}`);
      const id = crypto.randomUUID();
      const next = addCategory(current, id, name);
      if (next) {
        current = next;
        ids.push([id, name]);
      }
    }
    if (ids.length > 0) edit((o) => ids.reduce((acc, [id, name]) => addCategory(acc, id, name) ?? acc, o));
  };

  const entry = (key: string, categoryId: string, nudge: boolean): EntryProps => ({
    cardKey: key,
    name: nameOf(key),
    printing: printingOfKey(catalog[key] ?? { setCode: "", key }),
    manaCost: costOf(key),
    copies: deck.main[key] ?? 0,
    categoryId,
    categories,
    selected: selected.has(key),
    onToggleSelect: () => toggleSelected(key),
    onZoom: () => props.onZoom(key),
    onPreview: props.onPreview,
    onMore: () => props.onAddCards([key], null),
    onLess: () => {
      props.onPreview(null);
      onEdit((d) => removeCard(d, "main", key));
    },
    onMoveTo: (id) => move([key], id),
    onNudge: nudge && categoryId !== UNSORTED_ID ? (delta) => edit((o) => nudgeCard(o, key, delta)) : undefined,
  });

  const visibleKeys = columns.flatMap((c) => c.keys);
  const results = useMemo(
    () => filterDeckCards(owned, props.filter, factsOf ?? null, (c) => ownedCopies(inventory, c.key) - (deck.main[c.key] ?? 0) - (deck.side[c.key] ?? 0)),
    [owned, props.filter, factsOf, inventory, deck.main, deck.side],
  );
  const sideKeys = Object.keys(deck.side).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const placeTargetName = addTarget === UNSORTED_ID ? t("deck.organize.unsorted") : (org.categories.find((c) => c.id === addTarget)?.name ?? t("deck.organize.unsorted"));
  const coverKeys = [...new Set([...Object.keys(deck.main), ...Object.keys(deck.side)])].filter((k) => catalog[k]).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  return (
    <div className={styles.organizer} data-testid="deck-organizer">
      <div className={styles.toolbar}>
        <div role="group" aria-label={t("deck.organize.viewLabel")} className={styles.segmented}>
          {DECK_VIEWS.map((view: DeckView) => (
            <button key={view} type="button" aria-pressed={org.view === view} onClick={() => edit((o) => setView(o, view))}>{t(`deck.organize.views.${view}`)}</button>
          ))}
        </div>
        <form className={styles.newCategory} onSubmit={(e) => { e.preventDefault(); submitNew(); }}>
          <input className={styles.field} value={newName} onChange={(e) => { setNewName(e.target.value); setNameError(false); }} aria-label={t("deck.organize.newCategory")} placeholder={t("deck.organize.newCategory")} maxLength={30} />
          <button type="submit" className={styles.secondary} disabled={org.categories.length >= MAX_CATEGORIES}>{t("deck.organize.addCategory")}</button>
          <button type="button" className={styles.secondary} onClick={addPresets}>{t("deck.organize.addPresets")}</button>
        </form>
        <div className={styles.sortControls} role="group" aria-label={t("deck.organize.sortLabel")}>
          <label>
            {t("deck.organize.sortLabel")}
            <select className={styles.moveSelect} value={sortKey} onChange={(e) => applySort(e.target.value as SortKey, sortDirection)} aria-label={t("deck.organize.sortLabel")}>
              {SORT_KEYS.map((key) => (
                <option key={key} value={key}>{t(`deck.organize.sortKeys.${key}`)}</option>
              ))}
            </select>
          </label>
          <button type="button" className={styles.secondary} aria-label={t("deck.organize.sortDirection")} title={t("deck.organize.sortDirection")} onClick={() => applySort(sortKey, sortDirection === "asc" ? "desc" : "asc")}>{sortDirection === "asc" ? "↑" : "↓"}</button>
        </div>
        <div className={styles.toolbarEnd}>
          <button type="button" className={styles.secondary} aria-pressed={searchOpen} onClick={() => setSearchOpen((v) => !v)}>{t("deck.organize.searchToggle")}</button>
          <button type="button" className={styles.secondary} aria-pressed={statsOpen} onClick={() => setStatsOpen((v) => !v)}>{t("deck.organize.statsToggle")}</button>
          <button type="button" className={styles.secondary} aria-expanded={coverOpen} onClick={() => setCoverOpen((v) => !v)}>{t("deck.organize.coverToggle")}</button>
        </div>
      </div>
      {nameError && <p role="alert" className={styles.error}>{t("deck.organize.nameRefused")}</p>}

      {selected.size > 0 && (
        <div className={styles.selectionBar} role="region" aria-label={t("deck.organize.selectionBar")}>
          <span>{t("deck.organize.selected", { count: selected.size })}</span>
          <label>
            {t("deck.organize.moveSelected")}
            <select
              className={styles.moveSelect}
              value=""
              aria-label={t("deck.organize.moveSelected")}
              onChange={(e) => {
                if (!e.target.value) return;
                move([...selected], e.target.value);
                setSelected(new Set());
              }}
            >
              <option value="" disabled>…</option>
              <option value={UNSORTED_ID}>{t("deck.organize.unsorted")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <button type="button" className={styles.secondary} onClick={() => setSelected(new Set())}>{t("deck.organize.clearSelection")}</button>
        </div>
      )}

      {coverOpen && (
        <section className={styles.coverPicker} aria-label={t("deck.organize.coverTitle")}>
          <h3 className={styles.statsTitle}>{t("deck.organize.coverTitle")}</h3>
          <div className={styles.coverGrid} role="group" aria-label={t("deck.organize.coverTitle")}>
            <button type="button" className={styles.coverOption} data-active={org.cover === null} aria-pressed={org.cover === null} onClick={() => edit((o) => setCover(o, null))}>
              <span className={styles.coverAuto}>{t("deck.organize.coverAuto")}</span>
            </button>
            {coverKeys.map((key) => (
              <button key={key} type="button" className={styles.coverOption} data-active={org.cover === key} aria-pressed={org.cover === key} aria-label={t("deck.organize.coverPick", { name: nameOf(key) })} title={nameOf(key)} onClick={() => edit((o) => setCover(o, key))}>
                <DeckCover name={nameOf(key)} printing={printingOfKey(catalog[key])} className={styles.coverArt} />
              </button>
            ))}
          </div>
        </section>
      )}

      <div className={styles.layout}>
        {searchOpen && (
          <aside className={styles.searchPanel} aria-label={t("deck.organize.searchToggle")}>
            <DeckCardFilters filter={props.filter} onChange={props.onFilterChange} hasCardData={!!factsOf} shown={results.length} total={owned.length} editions={props.ownedEditions} />
            <div className={styles.addBar}>
              <label>
                {t("deck.organize.addTo")}
                <select className={styles.moveSelect} value={addTarget} onChange={(e) => setAddTarget(e.target.value)} aria-label={t("deck.organize.addTo")}>
                  <option value={UNSORTED_ID}>{t("deck.organize.unsorted")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className={styles.primary}
                disabled={picked.size === 0}
                onClick={() => {
                  props.onAddCards([...picked], addTarget);
                  setPicked(new Set());
                }}
              >
                {t("deck.organize.addPicked", { count: picked.size, category: placeTargetName })}
              </button>
            </div>
            <ul className={styles.results}>
              {results.map((card) => {
                const free = ownedCopies(inventory, card.key) - (deck.main[card.key] ?? 0) - (deck.side[card.key] ?? 0);
                return (
                  <li key={card.key} data-spent={free <= 0}>
                    <input
                      type="checkbox"
                      checked={picked.has(card.key)}
                      aria-label={t("deck.organize.pick", { name: card.name })}
                      onChange={() => setPicked((s) => { const next = new Set(s); if (!next.delete(card.key)) next.add(card.key); return next; })}
                    />
                    <ResultThumb name={card.name} printing={printingOfKey(card)} />
                    <span className={styles.resultName}>{card.name}</span>
                    <span className={styles.resultFree}>×{free}</span>
                    <button type="button" className={styles.mini} aria-label={t("deck.organize.addOne", { name: card.name, category: placeTargetName })} onClick={() => props.onAddCards([card.key], addTarget)}>+</button>
                  </li>
                );
              })}
            </ul>
          </aside>
        )}

        <div className={styles.main}>
          {visibleKeys.length === 0 && org.view !== "categories" && <p className={styles.hint}>{t("deck.organize.emptyDeck")}</p>}

          {org.view === "categories" && (
            <div className={styles.board} data-testid="board">
              {columns.map((column) => {
                const realIndex = org.categories.findIndex((c) => c.id === column.id);
                const over = drag?.over?.categoryId === column.id ? drag.over.index : null;
                const dragged = new Set(drag?.keys ?? []);
                return (
                  <OrganizerColumn
                    key={column.id}
                    column={column}
                    index={realIndex}
                    count={org.categories.length}
                    mana={totalManaValue(column.keys, deck, catalog, factsOf ?? null)}
                    isDropTarget={over !== null}
                    dropIndex={over}
                    categories={categories}
                    onRename={(name) => {
                      // Naming the unsorted column turns it into a category holding the cards it showed.
                      if (column.id === UNSORTED_ID) {
                        const id = crypto.randomUUID();
                        if (!promoteUnsorted(org, id, name, column.keys)) return false;
                        edit((o) => promoteUnsorted(o, id, name, column.keys) ?? o);
                        return true;
                      }
                      if (!renameCategory(org, column.id, name)) return false;
                      edit((o) => renameCategory(o, column.id, name) ?? o);
                      return true;
                    }}
                    onMove={(delta) => edit((o) => moveCategory(o, column.id, realIndex + delta))}
                    onDelete={(moveTo) => edit((o) => deleteCategory(o, column.id, moveTo))}
                  >
                    {column.keys.flatMap((key, i) => {
                      const nodes = [];
                      if (over === i) nodes.push(<li key={`line-${key}`} className={styles.dropLine} aria-hidden="true" />);
                      nodes.push(<CardTile key={key} {...entry(key, column.id, true)} dragProps={tileProps(key)} dragging={dragged.has(key)} />);
                      return nodes;
                    }).concat(over !== null && over >= column.keys.length ? [<li key="line-end" className={styles.dropLine} aria-hidden="true" />] : [])}
                  </OrganizerColumn>
                );
              })}
              {columns.length === 0 && <p className={styles.hint}>{t("deck.organize.emptyBoard")}</p>}
              {/* Drop target to take a card back out of every category even when the unsorted column is hidden. */}
              {drag && !columns.some((c) => c.id === UNSORTED_ID) && (
                <section className={styles.column} data-drop-category={UNSORTED_ID} data-over={drag.over?.categoryId === UNSORTED_ID} aria-hidden="true">
                  <header className={styles.columnHead}><h3 className={styles.columnName}>{t("deck.organize.unsorted")}</h3></header>
                  <ul className={styles.tiles}><li className={styles.empty}>{t("deck.organize.dropHere")}</li></ul>
                </section>
              )}
              <section className={styles.column} data-fixed="side" aria-label={t("deck.side")} data-testid="column-side">
                <header className={styles.columnHead}>
                  <h3 className={styles.columnName}>{t("deck.side")}</h3>
                  <span className={styles.columnCount}>{t("deck.cardsCount", { count: sideKeys.reduce<number>((n, k) => n + deck.side[k], 0) })}</span>
                </header>
                <ul className={styles.tiles}>
                  {sideKeys.map((key) => (
                    <li key={key} className={styles.sideRow} onMouseEnter={() => props.onPreview(key)} onMouseLeave={() => props.onPreview(null)}>
                      <button type="button" className={styles.rowName} onClick={() => props.onZoom(key)} aria-label={t("deck.zoomCard", { name: nameOf(key) })}>{deck.side[key]}× {nameOf(key)}</button>
                      <button type="button" className={styles.mini} aria-label={`${t("deck.toMain")}: ${nameOf(key)}`} title={t("deck.toMain")} onClick={() => { props.onPreview(null); props.onToggleSide(key, "side"); }}>↑</button>
                    </li>
                  ))}
                  {sideKeys.length === 0 && <li className={styles.empty}>{t("deck.zoneEmpty")}</li>}
                </ul>
              </section>
            </div>
          )}

          {org.view === "list" && (
            <div className={styles.listView} data-testid="list-view">
              {columns.map((c) => (
                <section key={c.id} aria-label={c.name ?? t("deck.organize.unsorted")}>
                  <h3 className={styles.listHead}>{c.name ?? t("deck.organize.unsorted")} <span>({c.copies})</span></h3>
                  <ul className={styles.listRows}>
                    {c.keys.map((key) => <ListRow key={key} {...entry(key, c.id, false)} />)}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        {statsOpen && (
          <StatsPanel
            stats={stats}
            hasData={!!factsOf}
            perCategory={columns.map((c) => ({ id: c.id, name: c.name ?? t("deck.organize.unsorted"), copies: c.copies }))}
          />
        )}
      </div>

      <p className={styles.srOnly} role="status" aria-live="polite" data-testid="organizer-status">{announcement}</p>
      {drag && <DragGhost keys={drag.keys} x={drag.x} y={drag.y} nameOf={nameOf} />}
    </div>
  );
}

function ResultThumb({ name, printing }: { name: string; printing: ReturnType<typeof printingOfKey> }) {
  const url = useCardPicture(name, printing);
  return <span className={styles.thumb}>{url ? <img src={url} alt="" draggable={false} loading="lazy" /> : null}</span>;
}

/** The card (or the count of cards) following the pointer during a drag. */
function DragGhost({ keys, x, y, nameOf }: { keys: string[]; x: number; y: number; nameOf: (key: string) => string }) {
  const { t } = useTranslation("campaign");
  return (
    <div className={styles.ghost} style={{ left: x + 12, top: y + 12 }} aria-hidden="true" data-testid="drag-ghost">
      {keys.length === 1 ? nameOf(keys[0]) : t("deck.organize.dragMany", { count: keys.length })}
    </div>
  );
}
