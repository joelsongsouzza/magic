import { useTranslation } from "react-i18next";

import type { EnemyDeck } from "../../../campaign/core/enemyDeck";
import styles from "./Play.module.css";

const PIP: Record<string, string> = { W: "#e9dca0", U: "#4f8fd8", B: "#7d6a92", R: "#d9553b", G: "#4fa35f" };

/** The colours of a deck as small gems. */
export function ColorPips({ colors }: { colors: readonly string[] }) {
  return (
    <span className={styles.pips} aria-hidden="true">
      {colors.map((c) => (
        <span key={c} className={styles.pip} style={{ background: PIP[c] ?? "#888" }} />
      ))}
    </span>
  );
}

/** The enemy drawn for a match, with the buttons to draw another and to play. */
export function EnemyPanel({
  enemy, drawing, failed, canDraw, canPlay, starting, error, onDraw, onPlay,
}: {
  enemy: EnemyDeck | null;
  drawing: boolean;
  failed: boolean;
  canDraw: boolean;
  canPlay: boolean;
  starting: boolean;
  error: boolean;
  onDraw: () => void;
  onPlay: () => void;
}) {
  const { t } = useTranslation("campaign");
  const colorsText = (colors: readonly string[]) => colors.map((c) => t(`quick.colors.${c as "W"}`)).join(t("quick.colorJoin"));
  const aura = enemy?.colors.map((c) => PIP[c]).filter(Boolean) ?? [];
  return (
    <section className={styles.panel} aria-labelledby="enemy-title">
      <h2 id="enemy-title" className={styles.panelTitle}>{t("quick.enemy")}</h2>
      <div className={styles.enemy} style={aura.length > 0 ? ({ "--aura-a": aura[0], "--aura-b": aura[1] ?? aura[0] } as React.CSSProperties) : undefined}>
        {drawing && <p className={styles.muted}>{t("quick.drawing")}</p>}
        {!drawing && enemy && (
          <p className={styles.enemyName}>
            <ColorPips colors={enemy.colors} />
            {t("quick.enemyName", { colors: colorsText(enemy.colors) })} — {enemy.setCode}
          </p>
        )}
        {!drawing && failed && <p className={styles.error}>{t("quick.enemyFailed")}</p>}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} disabled={drawing || !canDraw} onClick={onDraw}>{t("quick.drawAnother")}</button>
        <button type="button" className={styles.playButton} disabled={!canPlay || starting} onClick={onPlay}>
          {starting ? t("quick.starting") : t("quick.play")}
        </button>
      </div>
      {error && <p className={styles.error}>{t("quick.startError")}</p>}
    </section>
  );
}
