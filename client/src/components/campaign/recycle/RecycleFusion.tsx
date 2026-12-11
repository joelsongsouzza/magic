import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Rarity } from "../../../campaign/core/limitedPool";
import { useCardPicture } from "../collection/useCardPicture";
import { useMotion } from "../home/useMotion";
import styles from "./Recycle.module.css";

const FUSE_MS = 1900;

/**
 * What recycling made: ten card backs gather into a flash and the new card appears (a click, Skip or Esc moves ahead; with reduced
 * motion the card shows at once). It only presents a result the store has already applied.
 */
export function RecycleFusion({ name, rarity, onClose }: { name: string; rarity: Rarity | null; onClose: () => void }) {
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
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className={styles.piece} style={{ ["--i" as string]: i }} />
            ))}
          </div>
          <p className={styles.hint}>{t("recycle.fusion.working")}</p>
        </>
      ) : (
        <section className={styles.result} aria-label={t("recycle.fusion.result")}>
          <h2 className={styles.resultTitle}>{t("recycle.fusion.result")}</h2>
          <div className={styles.resultCard} data-rarity={rarity ?? undefined}>
            {url ? <img src={url} alt={name} draggable={false} /> : <div className={styles.frame} role="img" aria-label={name}>{name}</div>}
          </div>
          <p className={styles.resultName}>{name}</p>
          <button type="button" className={styles.primary} onClick={onClose} autoFocus>{t("recycle.fusion.continue")}</button>
        </section>
      )}
    </div>
  );
}
