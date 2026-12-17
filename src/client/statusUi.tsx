import { StatusBadge, type BadgeIcon, type BadgeTone } from './ui/components/StatusBadge/StatusBadge';
import { STATUS_LABELS } from '../shared/status.ts';
import type { Status } from '../shared/types.ts';

/** Status colors are reserved for status, and always come with an icon and a word. */
const look: Record<Status, { tone: BadgeTone; icon: BadgeIcon }> = {
  late: { tone: 'danger', icon: 'error' },
  at_risk: { tone: 'warning', icon: 'warning' },
  on_track: { tone: 'info', icon: 'clock' },
  arrived: { tone: 'success', icon: 'success' },
};

export function DeliveryStatus({ status }: { status: Status }) {
  return (
    <StatusBadge tone={look[status].tone} icon={look[status].icon}>
      {STATUS_LABELS[status]}
    </StatusBadge>
  );
}
