/** Short reason lists, so logging a problem is one tap, not a paragraph. */

export const SHORT_REASONS = {
  vendor_short: 'Vendor shipped short',
  missing_on_truck: 'Missing from the truck',
  wrong_item: 'Wrong item sent',
  split_shipment: 'Split shipments',
} as const;

export const DAMAGED_REASONS = {
  transit_damage: 'Damaged in transit',
  temperature: 'Temperature out of range',
  packaging: 'Packaging failed',
} as const;

export const DATE_CHANGE_REASONS = {
  vendor_delay: 'Vendor delay',
  carrier_delay: 'Carrier delay',
  weather: 'Weather',
  order_change: 'Order changed by us',
  other: 'Other',
} as const;

export type ShortReason = keyof typeof SHORT_REASONS;
export type DamagedReason = keyof typeof DAMAGED_REASONS;
export type DateChangeReason = keyof typeof DATE_CHANGE_REASONS;

const ALL: Record<string, string> = { ...SHORT_REASONS, ...DAMAGED_REASONS, ...DATE_CHANGE_REASONS };

export function reasonLabel(code: string | null): string | null {
  if (code === null) return null;
  return ALL[code] ?? code;
}
