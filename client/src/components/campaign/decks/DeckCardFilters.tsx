import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ManaFontIcon } from "../../icons/ManaFontIcon";
import type { Rarity } from "../../../campaign/core/limitedPool";
import {
  activeFilterCount,
  CARD_TYPES,
  COLOR_CHOICES,
  EMPTY_DECK_FILTER,
  MANA_VALUE_BUCKETS,
  MANA_VALUE_CAP,
  SORT_KEYS,
  type ColorChoice,
  type DeckCardFilter,
  type NumberRange,
} from "../../../campaign/core/deckFilter";
import styles from "./Decks.module.css";

/** mana-font glyph per color button: the five mana symbols, colorless, and the multicolor gradient. */
const COLOR_ICON: Readonly<Record<ColorChoice, string>> = {
  W: "ms-w",
  U: "ms-u",
  B: "ms-b",
  R: "ms-r",
  G: "ms-g",
  C: "ms-c",
  M: "ms-multicolor",
};

const RARITIES: readonly Rarity[] = ["common", "uncommon", "rare", "mythic", "special", "bonus"];

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/**
 * The deck builder's search panel, with the most used Scryfall filters: name, color, type, rarity, mana value,
 * power and toughness, plus sorting. `hasCardData` is false when the card data file is missing, in which case only
 * the filters that need no card data stay enabled.
 */
export function DeckCardFilters({
  filter,
  onChange,
  hasCardData,
  shown,
  total,
  editions,
}: {
  filter: DeckCardFilter;
  onChange: (next: DeckCardFilter) => void;
  hasCardData: boolean;
  shown: number;
  total: number;
  /** Codes of the editions the player owns cards of; the edition filter offers exactly these. */
  editions: readonly string[];
}) {
  const { t } = useTranslation("campaign");
  const [open, setOpen] = useState(true);
  const active = activeFilterCount(filter);
  const set = (patch: Partial<DeckCardFilter>) => onChange({ ...filter, ...patch });

  const chip = (label: string, pressed: boolean, onClick: () => void, key: string, disabled = false) => (
    <button key={key} type="button" className={styles.filterChip} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
  const range = (label: string, value: NumberRange, update: (next: NumberRange) => void) => (
    <div className={styles.filterGroup}>
      <span className={styles.filterLabel}>{label}</span>
      <span className={styles.rangeRow}>
        <input
          className={styles.rangeInput}
          type="number"
          inputMode="numeric"
          min={0}
          value={value.min}
          disabled={!hasCardData}
          aria-label={t("deck.filter.rangeMin", { name: label })}
          placeholder={t("deck.filter.min")}
          onChange={(e) => update({ ...value, min: e.target.value })}
        />
        <span aria-hidden="true">–</span>
        <input
          className={styles.rangeInput}
          type="number"
          inputMode="numeric"
          min={0}
          value={value.max}
          disabled={!hasCardData}
          aria-label={t("deck.filter.rangeMax", { name: label })}
          placeholder={t("deck.filter.max")}
          onChange={(e) => update({ ...value, max: e.target.value })}
        />
      </span>
    </div>
  );

  return (
    <div className={styles.filterPanel} data-testid="deck-filters">
      <div className={styles.filterTop}>
        <input
          className={styles.field}
          type="search"
          value={filter.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder={t("collection.searchPlaceholder")}
          aria-label={t("collection.search")}
        />
        <button type="button" className={styles.secondary} aria-expanded={open} onClick={() => setOpen(!open)}>
          {t("deck.filter.toggle", { count: active })}
        </button>
      </div>

      {open && (
        <div className={styles.filterBody}>
          {!hasCardData && <p className={styles.note}>{t("deck.filter.noCardData")}</p>}

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>{t("deck.filter.colors")}</span>
            <span className={styles.chipRow}>
              {COLOR_CHOICES.map((color) => {
                const name = t(`deck.filter.color.${color}`);
                return (
                  <button
                    key={color}
                    type="button"
                    className={styles.colorChip}
                    aria-pressed={filter.colors.includes(color)}
                    aria-label={name}
                    title={name}
                    disabled={!hasCardData}
                    onClick={() => set({ colors: toggle(filter.colors, color) })}
                  >
                    <ManaFontIcon iconClass={`${COLOR_ICON[color]} ms-cost ms-shadow`} fallbackText={color} />
                  </button>
                );
              })}
              {chip(t("deck.filter.colorExact"), filter.colorMatch === "exact", () => set({ colorMatch: filter.colorMatch === "exact" ? "any" : "exact" }), "exact", !hasCardData)}
            </span>
          </div>

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>{t("deck.filter.types")}</span>
            <span className={styles.chipRow}>
              {CARD_TYPES.map((type) => chip(t(`deck.filter.type.${type}`), filter.types.includes(type), () => set({ types: toggle(filter.types, type) }), type, !hasCardData))}
            </span>
          </div>

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>{t("collection.rarity")}</span>
            <span className={styles.chipRow}>
              {RARITIES.map((rarity) => chip(t(`rarity.${rarity}`), filter.rarities.includes(rarity), () => set({ rarities: toggle(filter.rarities, rarity) }), rarity))}
            </span>
          </div>

          {editions.length > 1 && (
            <div className={styles.filterGroup}>
              <span className={styles.filterLabel}>{t("deck.filter.editions")}</span>
              <span className={styles.chipRow}>
                {editions.map((code) => chip(code, filter.editions.includes(code), () => set({ editions: toggle(filter.editions, code) }), code))}
              </span>
            </div>
          )}

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>{t("deck.filter.manaValue")}</span>
            <span className={styles.chipRow}>
              {MANA_VALUE_BUCKETS.map((value) =>
                chip(value === MANA_VALUE_CAP ? `${value}+` : String(value), filter.manaValues.includes(value), () => set({ manaValues: toggle(filter.manaValues, value) }), String(value), !hasCardData),
              )}
            </span>
          </div>

          <div className={styles.filterRow}>
            {range(t("deck.filter.power"), filter.power, (power) => set({ power }))}
            {range(t("deck.filter.toughness"), filter.toughness, (toughness) => set({ toughness }))}
          </div>

          <div className={styles.filterGroup}>
            <label className={styles.filterLabel} htmlFor="deck-filter-phrase">{t("deck.filter.phrase")}</label>
            <input
              id="deck-filter-phrase"
              className={styles.field}
              type="search"
              value={filter.phrase}
              disabled={!hasCardData}
              placeholder={t("deck.filter.phrasePlaceholder")}
              onChange={(e) => set({ phrase: e.target.value })}
            />
          </div>

          <div className={styles.filterRow}>
            <label className={styles.filterGroup}>
              <span className={styles.filterLabel}>{t("deck.filter.sortBy")}</span>
              <select className={styles.field} value={filter.sort} onChange={(e) => set({ sort: e.target.value as DeckCardFilter["sort"] })}>
                {SORT_KEYS.map((key) => (
                  <option key={key} value={key} disabled={!hasCardData && key !== "name" && key !== "rarity"}>{t(`deck.filter.sort.${key}`)}</option>
                ))}
              </select>
            </label>
            <label className={styles.filterGroup}>
              <span className={styles.filterLabel}>{t("deck.filter.order")}</span>
              <select className={styles.field} value={filter.direction} onChange={(e) => set({ direction: e.target.value as DeckCardFilter["direction"] })}>
                <option value="asc">{t("deck.filter.asc")}</option>
                <option value="desc">{t("deck.filter.desc")}</option>
              </select>
            </label>
          </div>

          <label className={styles.checkRow}>
            <input type="checkbox" checked={filter.availableOnly} onChange={(e) => set({ availableOnly: e.target.checked })} />
            {t("deck.filter.availableOnly")}
          </label>
        </div>
      )}

      <div className={styles.filterFoot}>
        <span aria-live="polite">{t("deck.filter.results", { shown, total })}</span>
        <button
          type="button"
          className={styles.secondary}
          disabled={active === 0 && filter.sort === "name" && filter.direction === "asc"}
          onClick={() => onChange(EMPTY_DECK_FILTER)}
        >
          {t("deck.filter.clear")}
        </button>
      </div>
    </div>
  );
}
