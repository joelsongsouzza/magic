import { useId } from 'react';
import type { MissionReward } from '../../../campaign/config/campaignConfig';
import { WildcardIcon } from './WildcardIcon';
import styles from './CampaignHome.module.css';

/** The gold coin of the campaign's purse. Decorative: the caller says the amount. */
export function CoinIcon({ size = 20, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#fff3c2" />
          <stop offset="0.55" stopColor="#e2bd6a" />
          <stop offset="1" stopColor="#a8761f" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="10" fill={`url(#${id})`} stroke="#8a6a2a" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="#8a6a2a" strokeOpacity="0.55" strokeWidth="1" />
      <path d="M12 7.6 13.4 10.6 16.6 11 14.3 13.2 14.9 16.4 12 14.8 9.1 16.4 9.7 13.2 7.4 11 10.6 10.6Z" fill="#8a6a2a" fillOpacity="0.7" />
    </svg>
  );
}

/** A pile of gold coins, the picture of a gold prize. Decorative: the caller says the amount. */
export function CoinPile({ size = 56 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  const coin = (cx: number, cy: number, key: string) => (
    <g key={key}>
      <ellipse cx={cx} cy={cy + 3} rx="17" ry="7" fill="#6e4b14" />
      <ellipse cx={cx} cy={cy} rx="17" ry="7" fill={`url(#${id}face)`} stroke="#8a6122" strokeWidth="1" />
      <ellipse cx={cx} cy={cy} rx="11" ry="4.2" fill="none" stroke="#a9792a" strokeWidth="0.9" opacity="0.8" />
    </g>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}face`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff4c4" />
          <stop offset="0.5" stopColor="#f0c860" />
          <stop offset="1" stopColor="#b98a2c" />
        </linearGradient>
        <radialGradient id={`${id}shine`} cx="40%" cy="30%" r="70%">
          <stop offset="0" stopColor="#fff9e0" />
          <stop offset="0.55" stopColor="#f2c65a" />
          <stop offset="1" stopColor="#a8761f" />
        </radialGradient>
      </defs>
      {[coin(20, 50, 'a'), coin(44, 50, 'b'), coin(20, 44, 'c'), coin(44, 44, 'd'), coin(32, 47, 'e'), coin(32, 41, 'f'), coin(26, 35, 'g'), coin(38, 35, 'h')]}
      <circle cx="32" cy="22" r="13" fill={`url(#${id}shine)`} stroke="#8a6122" strokeWidth="1.2" />
      <circle cx="32" cy="22" r="9" fill="none" stroke="#a9792a" strokeWidth="1" opacity="0.8" />
      <path d="M32 16.5v11M29 19c0-1.3 1.3-2 3-2s3 .7 3 2-1.3 1.8-3 2.2-3 .9-3 2.3 1.3 2 3 2 3-.7 3-2" fill="none" stroke="#7a5418" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M12 12l1.5 3 3 1.5-3 1.5L12 21l-1.5-3-3-1.5 3-1.5zM52 8l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="#fff4c4" opacity="0.9" />
    </svg>
  );
}

/** A sealed booster: a foil wrapper with crimped ends and a gem on its face. Decorative. */
export function PackPicture({ size = 56 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size * 0.78} height={size} viewBox="0 0 50 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}foil`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c9a6ff" />
          <stop offset="0.35" stopColor="#6d4fa0" />
          <stop offset="0.7" stopColor="#3a2470" />
          <stop offset="1" stopColor="#8f6ad8" />
        </linearGradient>
        <linearGradient id={`${id}gem`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff4c4" />
          <stop offset="1" stopColor="#d39a2c" />
        </linearGradient>
      </defs>
      <path d="M6 6h38l-1 4 1 4v40l-1 4 1 4H6l1-4-1-4V14l1-4z" fill={`url(#${id}foil)`} stroke="#2a1a50" strokeWidth="1.2" />
      <path d="M6 10h38M6 54h38" stroke="#e8dcff" strokeOpacity="0.55" strokeDasharray="2 1.5" />
      <path d="M12 6 9 58" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="5" />
      <path d="M25 22l9 10-9 10-9-10z" fill={`url(#${id}gem)`} stroke="#7a5418" strokeWidth="1.2" />
      <path d="M25 22v20M16 32h18" stroke="#7a5418" strokeOpacity="0.45" strokeWidth="0.8" />
    </svg>
  );
}

/** The picture of a mission's prize: coins for gold, a booster for boosters (with the Wildcard on its corner), the Wildcard alone. */
export function RewardPicture({ reward, size = 52 }: { reward: MissionReward; size?: number }) {
  if (reward.boosters) {
    return (
      <span className={styles.rewardPicture}>
        <PackPicture size={size} />
        {reward.wildcard && (
          <span className={styles.rewardCorner}>
            <WildcardIcon rarity={reward.wildcard} size={Math.round(size * 0.5)} />
          </span>
        )}
      </span>
    );
  }
  if (reward.wildcard) {
    return (
      <span className={styles.rewardPicture}>
        <WildcardIcon rarity={reward.wildcard} size={size} />
      </span>
    );
  }
  return (
    <span className={styles.rewardPicture}>
      <CoinPile size={size} />
    </span>
  );
}

/** The number on a prize's medallion: the gold, or how many boosters. */
export function rewardAmount(reward: MissionReward): string | null {
  if (reward.gold) return String(reward.gold);
  if (reward.boosters) return `×${reward.boosters}`;
  return null;
}
