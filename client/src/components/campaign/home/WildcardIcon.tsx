import { useId } from 'react';
type WildcardRarity = 'common' | 'uncommon' | 'rare' | 'mythic';

interface Palette {
  /** Light to dark metal of the coin's face, then its rim. */
  face: [string, string, string];
  rim: [string, string];
  /** The emblem's fill and its outline. */
  emblem: [string, string];
  glow: string;
}

const PALETTE: Record<WildcardRarity, Palette> = {
  common: { face: ['#f4f6fa', '#b3bcc9', '#6e7889'], rim: ['#e3e8f0', '#586172'], emblem: ['#ffffff', '#4b5565'], glow: '#aab4c4' },
  uncommon: { face: ['#e4f6ff', '#86c4e3', '#2f6f95'], rim: ['#c9ecfb', '#265b7c'], emblem: ['#ffffff', '#1f5675'], glow: '#6fc0ea' },
  rare: { face: ['#fff3c9', '#e4b957', '#a4731f'], rim: ['#ffe7a1', '#7b5413'], emblem: ['#fffaf0', '#7b5413'], glow: '#f0c860' },
  mythic: { face: ['#ffd2b0', '#ee6a3a', '#9c2511'], rim: ['#ffb78f', '#6e1708'], emblem: ['#fff1e6', '#7a1c0c'], glow: '#ff7a45' },
};

/** The emblem of each rarity, on a 100 x 100 face centred at 50,50: a pip, a diamond, a star and a burst. */
function Emblem({ rarity }: { rarity: WildcardRarity }) {
  switch (rarity) {
    case 'common':
      return <circle cx="50" cy="50" r="13" />;
    case 'uncommon':
      return <path d="M50 27 L68 50 L50 73 L32 50 Z" />;
    case 'rare':
      return <path d="M50 25 L57.5 42.5 L76 44 L62 56.5 L66.5 75 L50 65 L33.5 75 L38 56.5 L24 44 L42.5 42.5 Z" />;
    default:
      return (
        <path d="M50 20 L56 38 L74 30 L64 46 L82 50 L64 54 L74 70 L56 62 L50 80 L44 62 L26 70 L36 54 L18 50 L36 46 L26 30 L44 38 Z" />
      );
  }
}

/**
 * The coin of a Wildcard: a milled metal rim, a bevelled face and an emblem that grows with the rarity (pip, diamond, star,
 * burst), silver, ice, gold and ember. Decorative: the caller names it.
 */
export function WildcardIcon({ rarity, size = 40, className }: { rarity: WildcardRarity; size?: number; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const p = PALETTE[rarity];
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      style={{ filter: `drop-shadow(0 0 ${rarity === 'mythic' ? 7 : rarity === 'rare' ? 5 : 3}px ${p.glow}88)` }}
    >
      <defs>
        <linearGradient id={`${id}-rim`} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0" stopColor={p.rim[0]} />
          <stop offset="1" stopColor={p.rim[1]} />
        </linearGradient>
        <radialGradient id={`${id}-face`} cx="35%" cy="28%" r="85%">
          <stop offset="0" stopColor={p.face[0]} />
          <stop offset="0.5" stopColor={p.face[1]} />
          <stop offset="1" stopColor={p.face[2]} />
        </radialGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id}-rim)`} />
      <circle cx="50" cy="50" r="44.5" fill="none" stroke={p.rim[1]} strokeOpacity="0.55" strokeWidth="3" strokeDasharray="2.2 2.6" />
      <circle cx="50" cy="50" r="40" fill={`url(#${id}-face)`} stroke={p.rim[1]} strokeOpacity="0.6" strokeWidth="1.2" />
      <circle cx="50" cy="50" r="34" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1" />
      <g fill={p.emblem[0]} stroke={p.emblem[1]} strokeWidth="2.6" strokeLinejoin="round" paintOrder="stroke">
        <Emblem rarity={rarity} />
      </g>
      <path d="M17 42 A36 36 0 0 1 58 14" fill="none" stroke={`url(#${id}-shine)`} strokeWidth="5" strokeLinecap="round" />
      {rarity === 'mythic' && (
        <g fill="#fff" opacity="0.95">
          <path d="M80 18 L82 24 L88 26 L82 28 L80 34 L78 28 L72 26 L78 24 Z" />
          <path d="M20 74 L21.5 78 L26 79.5 L21.5 81 L20 85 L18.5 81 L14 79.5 L18.5 78 Z" />
        </g>
      )}
    </svg>
  );
}
