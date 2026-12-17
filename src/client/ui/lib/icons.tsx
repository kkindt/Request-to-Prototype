import type { ReactNode, SVGProps } from 'react';

/**
 * The library's full icon set: ten inline SVGs drawn on a 20px grid.
 * Icons are always decorative (aria-hidden). Meaning is carried by the text
 * next to them, so nothing relies on an icon alone (WCAG 1.1.1, 1.4.1).
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const InfoIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="10" cy="10" r="7.5" /><path d="M10 9v5M10 6.2v.1" /></Svg>
);
export const SuccessIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="10" cy="10" r="7.5" /><path d="m6.8 10.2 2.2 2.2 4.2-4.6" /></Svg>
);
export const WarningIcon = (p: IconProps) => (
  <Svg {...p}><path d="M10 2.8 18 16.5H2z" /><path d="M10 8v4M10 14.4v.1" /></Svg>
);
export const ErrorIcon = (p: IconProps) => (
  <Svg {...p}><path d="M6.9 2.5h6.2l4.4 4.4v6.2l-4.4 4.4H6.9l-4.4-4.4V6.9z" /><path d="M10 6.5v4.2M10 13.4v.1" /></Svg>
);
export const CloseIcon = (p: IconProps) => (
  <Svg {...p}><path d="m5 5 10 10M15 5 5 15" /></Svg>
);
export const ChevronIcon = ({ direction = 'right', ...p }: IconProps & { direction?: 'left' | 'right' | 'down' | 'up' }) => {
  const rotate = { right: 0, down: 90, left: 180, up: 270 }[direction];
  return (
    <Svg {...p}><path d="m8 5 5 5-5 5" transform={`rotate(${rotate} 10 10)`} /></Svg>
  );
};
export const SortIcon = ({ direction, ...p }: IconProps & { direction?: 'ascending' | 'descending' | 'none' }) => (
  <Svg {...p}>
    <path d="m6.5 8 3.5-3.5L13.5 8" opacity={direction === 'descending' ? 0.3 : 1} />
    <path d="m6.5 12 3.5 3.5 3.5-3.5" opacity={direction === 'ascending' ? 0.3 : 1} />
  </Svg>
);
export const LockIcon = (p: IconProps) => (
  <Svg {...p}><rect x="4" y="9" width="12" height="8.5" rx="1.5" /><path d="M6.8 9V6.5a3.2 3.2 0 0 1 6.4 0V9" /></Svg>
);
export const DraftIcon = (p: IconProps) => (
  <Svg {...p}><path d="M12.8 3.7 16.3 7.2 7.5 16H4v-3.5z" /><path d="m11 5.5 3.5 3.5" /></Svg>
);
export const ClockIcon = (p: IconProps) => (
  <Svg {...p}><circle cx="10" cy="10" r="7.5" /><path d="M10 6v4.2l2.8 1.8" /></Svg>
);
