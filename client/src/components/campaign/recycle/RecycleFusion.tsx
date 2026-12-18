import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Rarity } from "../../../campaign/core/limitedPool";
import { useCardPicture } from "../collection/useCardPicture";
import { useMotion } from "../home/useMotion";
import styles from "./Recycle.module.css";

// Last card lands at ~2.24s, flash + shockwave start at 2.15s and end by ~2.95s (see Recycle.module.css).
const FUSE_MS = 3000;
const CARDS = 10;
const SPARKS = 18;

/**
 * What recycling made: ten cards spiral into a glowing rune circle, burst in a flash and the new card flips over under rotating
 * rays of light (a click, Skip or Esc moves ahead; with reduced motion the card shows at once). It only presents a result the
 * store has already applied.
 */
export function RecycleFusion({
  name,
  rarity,
  fresh,
  onClose,
}: {
  name: string;
  rarity: Rarity | null;
  fresh: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("campaign");
  const animated = useMotion();
  const url = useCardPicture(name);
  const [stage, setStage] = useState<"gather" | "result">(animated ? "gather" : "result");
  const finish = useCallback(() => setStage("result"), []);

  useEffect(() => {
    if (stage !== "gather") return;
    const timer = setTimeout(finish, FUSE_MS);
    return () => clearTimeout(timer);
  }, [stage, finish]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (stage === "gather") finish();
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, finish, onClose]);

  return (
    <div className={`${styles.overlay} ${animated ? "" : styles.reduced}`} role="dialog" aria-modal="true" aria-label={t("recycle.fusion.dialog")}>
      {stage === "gather" ? (
        <>
          <button type="button" className={styles.skip} onClick={finish}>{t("recycle.fusion.skip")}</button>
          <div className={styles.stage} aria-hidden="true">
            <span className={styles.rune} />
            <span className={`${styles.rune} ${styles.runeInner}`} />
            <span className={styles.core} />
            {Array.from({ length: CARDS }, (_, i) => (
              <span key={i} className={styles.piece} style={{ ["--i" as string]: i }} />
            ))}
            <span className={styles.shockwave} />
            <span className={styles.flash} />
          </div>
          <p className={styles.hint}>{t("recycle.fusion.working")}</p>
        </>
      ) : (
        <section className={styles.result} aria-label={t("recycle.fusion.result")} data-rarity={rarity ?? undefined}>
          <span className={styles.rays} aria-hidden="true" />
          <div className={styles.sparks} aria-hidden="true">
            {Array.from({ length: SPARKS }, (_, i) => (
              <span key={i} className={styles.spark} style={{ ["--i" as string]: i }} />
            ))}
          </div>
          <h2 className={styles.resultTitle}>{fresh ? t("recycle.fusion.newCard") : t("recycle.fusion.result")}</h2>
          <div className={styles.flip}>
            <div className={styles.flipper}>
              <div className={styles.back} aria-hidden="true" />
              <div className={styles.resultCard} data-rarity={rarity ?? undefined}>
                {url ? <img src={url} alt={name} draggable={false} /> : <div className={styles.frame} role="img" aria-label={name}>{name}</div>}
              </div>
            </div>
          </div>
          <p className={styles.resultName}>{name}</p>
          {fresh && <span className={styles.newBadge}>{t("recycle.fusion.badgeNew")}</span>}
          <button type="button" className={styles.primary} onClick={onClose} autoFocus>{t("recycle.fusion.continue")}</button>
        </section>
      )}
    </div>
  );
}
