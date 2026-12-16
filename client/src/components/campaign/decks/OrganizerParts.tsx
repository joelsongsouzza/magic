import { useTranslation } from "react-i18next";

import type { SourcePrinting } from "../../../hooks/useCardImage";
import { RichLabel } from "../../mana/RichLabel";
import { ManaCurve } from "../../deck-builder/ManaCurve";
import { UNSORTED_ID } from "../../../campaign/core/deckOrganization";
import type { DeckStats } from "../../../campaign/core/deckStats";
import { useCardPicture } from "../collection/useCardPicture";
import { DeckCover } from "./DeckCover";
import styles from "./Organizer.module.css";

export interface CategoryChoice {
  id: string;
  name: string;
}

/** What every card entry (tile or row) of the board needs to render and to act. */
export interface EntryProps {
  cardKey: string;
  name: string;
  printing: SourcePrinting;
  manaCost: string;
  copies: number;
  categoryId: string;
  categories: readonly CategoryChoice[];
  selected: boolean;
  onToggleSelect: () => void;
  onZoom: () => void;
  onPreview: (key: string | null) => void;
  onMore: () => void;
  onLess: () => void;
  onMoveTo: (categoryId: string) => void;
  onNudge?: (delta: -1 | 1) => void;
}

/** The category `<select>` shared by tiles and list rows: the keyboard and touch way to move a card. */
export function CategorySelect({ name, value, categories, onChange }: { name: string; value: string; categories: readonly CategoryChoice[]; onChange: (id: string) => void }) {
  const { t } = useTranslation("campaign");
  return (
    <select className={styles.moveSelect} aria-label={t("deck.organize.moveTo", { name })} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value={UNSORTED_ID}>{t("deck.organize.unsorted")}</option>
      {categories.map((c) => (
        <option key={c.id} value={c.id}>{c.name}</option>
      ))}
    </select>
  );
}

/** One card entry of a column: a strip of the card's art with its count and name, and its controls. */
export function CardTile(props: EntryProps & { dragProps: Record<string, unknown>; dragging: boolean }) {
  const { t } = useTranslation("campaign");
  const { cardKey, name, printing, manaCost, copies, selected, dragProps, dragging } = props;
  const url = useCardPicture(name, printing, "art_crop");
  return (
    <li className={styles.tile} data-selected={selected} data-dragging={dragging} data-testid={`tile-${cardKey}`} {...dragProps} onMouseEnter={() => props.onPreview(cardKey)} onMouseLeave={() => props.onPreview(null)}>
      <div className={styles.strip}>
        <button type="button" className={styles.stripButton} aria-label={t("deck.zoomCard", { name })} onClick={props.onZoom}>
          {url ? <img src={url} alt="" draggable={false} loading="lazy" /> : null}
          <span className={styles.stripLabel}>
            <span className={styles.stripCount}>{copies}×</span>
            <span className={styles.stripName}>{name}</span>
            <RichLabel text={manaCost} size="xs" className={styles.stripCost} />
          </span>
        </button>
        <button type="button" data-drag-handle className={styles.grip} aria-label={t("deck.organize.drag", { name })} tabIndex={-1}>⠿</button>
        <input type="checkbox" className={styles.check} checked={selected} onChange={props.onToggleSelect} aria-label={t("deck.organize.select", { name })} />
      </div>
      <div className={styles.controls}>
        <button type="button" className={styles.mini} aria-label={t("deck.removeOne", { name })} onClick={props.onLess}>−</button>
        <button type="button" className={styles.mini} aria-label={t("deck.addCopy", { name })} onClick={props.onMore}>+</button>
        {props.onNudge && (
          <>
            <button type="button" className={styles.mini} aria-label={t("deck.organize.moveUp", { name })} onClick={() => props.onNudge?.(-1)}>↑</button>
            <button type="button" className={styles.mini} aria-label={t("deck.organize.moveDown", { name })} onClick={() => props.onNudge?.(1)}>↓</button>
          </>
        )}
        <CategorySelect name={name} value={props.categoryId} categories={props.categories} onChange={props.onMoveTo} />
      </div>
    </li>
  );
}

/** The card as a full picture, for the grid view. */
export function GridCard(props: EntryProps) {
  const { t } = useTranslation("campaign");
  const { cardKey, name, printing, copies, selected } = props;
  const url = useCardPicture(name, printing);
  return (
    <li className={styles.gridCard} data-selected={selected} data-testid={`grid-${cardKey}`}>
      <button type="button" className={styles.gridPicture} aria-label={t("deck.zoomCard", { name })} onClick={props.onZoom}>
        {url ? <img src={url} alt={name} draggable={false} loading="lazy" /> : <span className={styles.frame}>{name}</span>}
        <span className={styles.badge}>{copies}×</span>
      </button>
      <label className={styles.gridPick}>
        <input type="checkbox" checked={selected} onChange={props.onToggleSelect} aria-label={t("deck.organize.select", { name })} />
      </label>
    </li>
  );
}

/** A compact row for the list view: count, name, cost, category and the controls. */
export function ListRow(props: EntryProps) {
  const { t } = useTranslation("campaign");
  const { cardKey, name, manaCost, copies, selected } = props;
  return (
    <li className={styles.row} data-selected={selected} data-testid={`row-${cardKey}`} onMouseEnter={() => props.onPreview(cardKey)} onMouseLeave={() => props.onPreview(null)}>
      <input type="checkbox" checked={selected} onChange={props.onToggleSelect} aria-label={t("deck.organize.select", { name })} />
      <DeckCover name={name} printing={props.printing} className={styles.rowArt} />
      <span className={styles.rowCount}>{copies}×</span>
      <button type="button" className={styles.rowName} onClick={props.onZoom} aria-label={t("deck.zoomCard", { name })}>{name}</button>
      <RichLabel text={manaCost} size="xs" className={styles.rowCost} />
      <CategorySelect name={name} value={props.categoryId} categories={props.categories} onChange={props.onMoveTo} />
      <button type="button" className={styles.mini} aria-label={t("deck.removeOne", { name })} onClick={props.onLess}>−</button>
      <button type="button" className={styles.mini} aria-label={t("deck.addCopy", { name })} onClick={props.onMore}>+</button>
    </li>
  );
}

/** Deck composition from the cards' real data; the mana curve is the deck builder's own chart. */
export function StatsPanel({ stats, perCategory, hasData }: { stats: DeckStats; perCategory: readonly { id: string; name: string; copies: number }[]; hasData: boolean }) {
  const { t } = useTranslation("campaign");
  const colorTotal = Object.values(stats.colors).reduce((a, b) => a + b, 0);
  return (
    <section className={styles.stats} aria-label={t("deck.organize.statsTitle")} data-testid="deck-stats">
      <h3 className={styles.statsTitle}>{t("deck.organize.statsTitle")}</h3>
      <dl className={styles.statList}>
        <div><dt>{t("deck.organize.statTotal")}</dt><dd data-testid="stat-total">{stats.total}</dd></div>
        <div><dt>{t("deck.organize.statCreatures")}</dt><dd data-testid="stat-creatures">{hasData ? stats.creatures : "–"}</dd></div>
        <div><dt>{t("deck.organize.statLands")}</dt><dd data-testid="stat-lands">{hasData ? stats.lands : "–"}</dd></div>
      </dl>
      {hasData ? (
        <>
          <ManaCurve cmcValues={stats.manaValues} />
          <h4 className={styles.statsSub}>{t("deck.organize.statColors")}</h4>
          <ul className={styles.colorBars}>
            {(Object.keys(stats.colors) as (keyof DeckStats["colors"])[]).map((color) => (
              <li key={color} data-color={color}>
                <span>{t(`deck.filter.color.${color}`)}</span>
                <span className={styles.bar}><span style={{ width: `${colorTotal === 0 ? 0 : (stats.colors[color] / colorTotal) * 100}%` }} /></span>
                <span>{stats.colors[color]}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className={styles.hint}>{t("deck.filter.noCardData")}</p>
      )}
      <h4 className={styles.statsSub}>{t("deck.organize.statByCategory")}</h4>
      <ul className={styles.catCounts}>
        {perCategory.map((c) => (
          <li key={c.id}><span>{c.name}</span><span>{c.copies}</span></li>
        ))}
      </ul>
    </section>
  );
}
