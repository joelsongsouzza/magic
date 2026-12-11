import type { CSSProperties, ReactNode } from 'react';
import { useMotion } from '../home/useMotion';
import styles from './BoosterPack.module.css';

export type BoosterKind = 'booster' | 'collector' | 'god';

/** Sets the pack is drawn at: the width in px, everything else scales from it. */
const SIZES = { sm: 104, md: 150, lg: 220 } as const;

const TEETH = 18;
const ZIG = 1.1;
const LID = 12;

/** A crimped edge: a zig-zag of `TEETH` teeth along y = `base` (percent of the pack's height). */
function zigzag(base: number, down: boolean): string[] {
  const out: string[] = [];
  for (let i = 0; i <= TEETH; i += 1) {
    const x = ((i * 100) / TEETH).toFixed(2);
    const bump = i % 2 === 0 ? 0 : ZIG;
    out.push(`${x}% ${(down ? base - bump : base + bump).toFixed(2)}%`);
  }
  return out;
}

/** The lid (the crimped strip torn off on opening) and the rest of the pack, cut from one full-size piece of art. */
const LID_CLIP = `polygon(${[...zigzag(0, false), '100% 12%', '0% 12%'].join(', ')})`;
const BODY_CLIP = `polygon(0% ${LID}%, 100% ${LID}%, ${[...zigzag(100, true).reverse()].join(', ')})`;

/** A stable 0-359 hue for an edition code, so every edition has its own colours without any artwork. */
export function editionHue(code: string): number {
  let hash = 7;
  for (let i = 0; i < code.length; i += 1) hash = (hash * 31 + code.charCodeAt(i)) % 3600;
  return hash % 360;
}

function Art({ children }: { children?: ReactNode }) {
  return (
    <span className={styles.art}>
      <span className={styles.crease} />
      <span className={`${styles.ridge} ${styles.ridgeTop}`} />
      <span className={`${styles.ridge} ${styles.ridgeBottom}`} />
      <span className={styles.sheen} />
      {children}
    </span>
  );
}

/** A faceted gem with the edition's code. */
function Emblem({ code }: { code: string }) {
  return (
    <svg className={styles.emblem} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <polygon className={styles.gemOuter} points="50,4 92,28 92,72 50,96 8,72 8,28" />
      <polygon className={styles.gemMid} points="50,14 82,33 82,67 50,86 18,67 18,33" />
      <polygon className={styles.gemFacetA} points="50,14 82,33 50,50 18,33" />
      <polygon className={styles.gemFacetB} points="50,50 82,33 82,67 50,86" />
      <polygon className={styles.gemFacetC} points="50,50 18,33 18,67 50,86" />
      <text className={styles.gemCode} x="50" y="56" textAnchor="middle" dominantBaseline="middle">
        {code.toUpperCase()}
      </text>
    </svg>
  );
}

/**
 * A sealed booster of an edition, drawn in CSS/SVG: crimped ends, a vertical crease, a metallic sheen, the edition's set symbol
 * and colours (taken from its code), its name and year. `collector` and `god` boosters are golden. With `tearing` the lid
 * peels away. Everything is decorative except the two texts, the name and the kind, shown once each.
 */
export function BoosterPack({
  edition,
  name,
  year,
  kindLabel,
  kind = 'booster',
  size = 'md',
  tearing = false,
  count,
  className,
}: {
  edition: string;
  name: string;
  year?: string;
  kindLabel: string;
  kind?: BoosterKind;
  size?: keyof typeof SIZES;
  tearing?: boolean;
  /** A badge with how many of these packs there are. */
  count?: number;
  className?: string;
}) {
  const animated = useMotion();
  const hue = editionHue(edition);
  const vars = {
    '--w': `${SIZES[size]}px`,
    '--h1': String(hue),
    '--h2': String((hue + 48) % 360),
    '--lid-clip': LID_CLIP,
    '--body-clip': BODY_CLIP,
  } as CSSProperties;
  const classes = [styles.pack, styles[kind], tearing ? styles.tearing : '', animated ? '' : styles.still, className ?? ''].filter(Boolean).join(' ');
  return (
    <span className={classes} style={vars} data-kind={kind} data-edition={edition}>
      <span className={styles.body}>
        <Art>
          <span className={styles.kind}>{kindLabel}</span>
          <Emblem code={edition} />
          <span className={styles.plate}>
            <span className={styles.name}>{name}</span>
            {year && <span className={styles.year}>{year}</span>}
          </span>
        </Art>
      </span>
      <span className={styles.lid} aria-hidden="true">
        <Art />
      </span>
      {count !== undefined && <span className={styles.count}>×{count}</span>}
    </span>
  );
}
