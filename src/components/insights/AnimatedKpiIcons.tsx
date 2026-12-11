import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Wallet / purse icon with animated coins falling in from above.
 */
export const AnimatedWalletCoinsIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`overflow-visible ${className}`}
    aria-hidden="true"
  >
    {/* Falling coins */}
    <circle cx="9.5" cy="3" r="1.4" fill="currentColor" stroke="none" className="animate-kpi-coin-1" />
    <circle cx="13.5" cy="2" r="1.2" fill="currentColor" stroke="none" className="animate-kpi-coin-2" />
    <circle cx="11.5" cy="4" r="1.1" fill="currentColor" stroke="none" className="animate-kpi-coin-3" />

    {/* Purse / Wallet body */}
    <g className="animate-kpi-wallet-catch">
      <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </g>
  </svg>
);

/**
 * Upward trend arrow with a growth spark drawing from bottom-left to top-right.
 */
export const AnimatedGrowthSparkIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Faint base guide */}
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" opacity="0.22" />
    {/* Animated growth spark line from bottom to top */}
    <polyline
      points="2 17 8.5 10.5 13.5 15.5 22 7"
      pathLength="100"
      className="animate-kpi-spark-draw"
    />
    <polyline points="16 7 22 7 22 13" className="animate-kpi-arrow-pulse" />
  </svg>
);

/**
 * Downward trend arrow with an inverse spark drawing from top-left to bottom-right.
 */
export const AnimatedOutflowSparkIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Faint base guide */}
    <polyline points="2 7 8.5 13.5 13.5 8.5 22 17" opacity="0.22" />
    {/* Animated inverse spark line from top to bottom */}
    <polyline
      points="2 7 8.5 13.5 13.5 8.5 22 17"
      pathLength="100"
      className="animate-kpi-spark-draw"
    />
    <polyline points="16 17 22 17 22 11" className="animate-kpi-arrow-pulse" />
  </svg>
);

/**
 * Bar chart icon with individual bars animating up and down.
 */
export const AnimatedMarginBarsIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 3v16a2 2 0 0 0 2 2h16" />
    <line x1="9" y1="17" x2="9" y2="11" className="animate-kpi-bar-1" />
    <line x1="14" y1="17" x2="14" y2="7" className="animate-kpi-bar-2" />
    <line x1="19" y1="17" x2="19" y2="13" className="animate-kpi-bar-3" />
  </svg>
);

/**
 * Repeat arrows rotating smoothly like flowing ribbons.
 */
export const AnimatedRibbonRepeatIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`animate-kpi-ribbon-spin ${className}`}
    aria-hidden="true"
  >
    <path d="m17 2 4 4-4 4" />
    <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <path d="m7 22-4-4 4-4" />
    <path d="M21 13v1a4 4 0 0 1-4 4H3" />
  </svg>
);
