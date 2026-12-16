import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { mainSize, type CampaignDeck, type CardCatalog } from "../../../campaign/core/deck";
import { coverOf } from "../decks/coverName";
import { DeckCover } from "../decks/DeckCover";
import styles from "./Play.module.css";

/** The decks that can be played as a hand of cards to pick one from (a radio each); `none` is shown, with the way to build one, when there are none. */
export function DeckHand({
  saveId,
  decks,
  chosenId,
  onChoose,
  catalog,
  none,
  name,
}: {
  saveId: string;
  decks: readonly CampaignDeck[];
  chosenId: string;
  onChoose: (id: string) => void;
  catalog: CardCatalog | null;
  none: string;
  name: string;
}) {
  const { t } = useTranslation("campaign");
  if (decks.length === 0) {
    return (
      <div className={styles.none}>
        <p>{none}</p>
        <Link to={`/campaign/${saveId}/decks`} className={styles.secondaryLink}>{t("play.goDecks")}</Link>
      </div>
    );
  }
  return (
    <ul className={styles.hand} role="radiogroup" aria-label={t("quick.deck")}>
      {decks.map((deck) => (
        <li key={deck.id}>
          <label className={styles.deckTile} data-chosen={chosenId === deck.id}>
            <input className={styles.radio} type="radio" name={name} checked={chosenId === deck.id} onChange={() => onChoose(deck.id)} />
            <span className={styles.deckArt}>
              <DeckCover name={coverOf(deck, catalog)?.name ?? null} printing={coverOf(deck, catalog)?.printing} className={styles.deckCover} />
              <span className={styles.deckName}>{deck.name}</span>
            </span>
            <span className={styles.deckMeta}>
              {t(`deck.formats.${deck.format}`)} · {t("deck.cardsCount", { count: mainSize(deck) })}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}
