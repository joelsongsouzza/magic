import { useState } from "react";
import { useTranslation } from "react-i18next";

import { MAX_CATEGORY_NAME_LENGTH, UNSORTED_ID, type DeckColumn } from "../../../campaign/core/deckOrganization";
import styles from "./Organizer.module.css";
import type { CategoryChoice } from "./OrganizerParts";

/** A column of the board: header (name, counts, menu) and the cards given as children. */
export function OrganizerColumn({
  column, index, count, mana, isDropTarget, dropIndex, categories, onRename, onMove, onDelete, children,
}: {
  column: DeckColumn;
  /** Position among the real categories (the unsorted column has none). */
  index: number;
  count: number;
  /** Total mana value of the column; null while card data is missing. */
  mana: number | null;
  isDropTarget: boolean;
  dropIndex: number | null;
  categories: readonly CategoryChoice[];
  /** Renames the column; the unsorted column becomes a real category with that name. `false` when the name is refused (blank or taken). */
  onRename: (name: string) => boolean;
  onMove: (delta: -1 | 1) => void;
  onDelete: (moveTo: string) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("campaign");
  const real = column.id !== UNSORTED_ID;
  const title = column.name ?? t("deck.organize.unsorted");
  const [menu, setMenu] = useState<"closed" | "open" | "delete">("closed");
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(title);
  const [moveTo, setMoveTo] = useState(UNSORTED_ID);
  const [renameFailed, setRenameFailed] = useState(false);
  const others = categories.filter((c) => c.id !== column.id);

  const startRename = () => {
    setDraftName(title);
    setRenameFailed(false);
    setEditing(true);
  };
  const stopRename = () => {
    setEditing(false);
    setRenameFailed(false);
  };
  /** Applies the typed name; an unchanged name just closes the field. */
  const submitRename = () => {
    if (draftName.trim() === title || onRename(draftName)) stopRename();
    else setRenameFailed(true);
  };

  return (
    <section className={styles.column} data-drop-category={column.id} data-over={isDropTarget} aria-label={title} data-testid={`column-${column.id}`} data-drop-index={dropIndex ?? undefined}>
      <header className={styles.columnHead}>
        {editing ? (
          <input
            className={styles.columnNameField}
            value={draftName}
            maxLength={MAX_CATEGORY_NAME_LENGTH}
            aria-label={t("deck.organize.renameLabel")}
            aria-invalid={renameFailed}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => { setDraftName(e.target.value.slice(0, MAX_CATEGORY_NAME_LENGTH)); setRenameFailed(false); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); submitRename(); }
              else if (e.key === "Escape") { e.preventDefault(); stopRename(); }
            }}
            // Leaving the field applies a valid name and drops an invalid one, so it never traps the pointer.
            onBlur={() => { if (draftName.trim() !== title) onRename(draftName); stopRename(); }}
          />
        ) : (
          <h3 className={styles.columnName}>
            <button type="button" className={styles.columnNameButton} title={t("deck.organize.renameLabel")} onClick={startRename}>{title}</button>
          </h3>
        )}
        <span className={styles.columnCount} data-testid={`count-${column.id}`}>{t("deck.cardsCount", { count: column.copies })}</span>
        {mana !== null && <span className={styles.columnMana} title={t("deck.organize.totalMana")}>MV {mana}</span>}
        {real && (
          <button type="button" className={styles.mini} aria-haspopup="menu" aria-expanded={menu !== "closed"} aria-label={t("deck.organize.columnMenu", { name: title })} onClick={() => setMenu((m) => (m === "closed" ? "open" : "closed"))}>⋯</button>
        )}
      </header>
      {menu === "open" && (
        <div className={styles.menu} role="menu" aria-label={t("deck.organize.columnMenu", { name: title })}>
          <button type="button" role="menuitem" disabled={index === 0} onClick={() => onMove(-1)}>{t("deck.organize.moveLeft")}</button>
          <button type="button" role="menuitem" disabled={index === count - 1} onClick={() => onMove(1)}>{t("deck.organize.moveRight")}</button>
          <button
            type="button"
            role="menuitem"
            onClick={() => (column.keys.length === 0 ? onDelete(UNSORTED_ID) : setMenu("delete"))}
          >
            {t("deck.organize.delete")}
          </button>
        </div>
      )}
      {menu === "delete" && (
        <div className={styles.menu} role="alertdialog" aria-label={t("deck.organize.deleteTitle", { name: title })}>
          <p>{t("deck.organize.deleteTitle", { name: title })}</p>
          <label className={styles.menuLabel}>
            {t("deck.organize.deleteMove")}
            <select className={styles.moveSelect} value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
              <option value={UNSORTED_ID}>{t("deck.organize.unsorted")}</option>
              {others.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <div className={styles.menuRow}>
            <button type="button" className={styles.mini} data-danger onClick={() => onDelete(moveTo)}>{t("deck.organize.confirmDelete")}</button>
            <button type="button" className={styles.mini} onClick={() => setMenu("closed")}>{t("deck.cancel")}</button>
          </div>
        </div>
      )}
      {renameFailed && <p role="alert" className={styles.menuError}>{t("deck.organize.nameRefused")}</p>}
      <ul className={styles.tiles}>
        {children}
        {column.keys.length === 0 && <li className={styles.empty}>{t("deck.organize.dropHere")}</li>}
      </ul>
    </section>
  );
}
