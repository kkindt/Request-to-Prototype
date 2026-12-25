import { useEffect, useRef } from 'react';
import { isIsoDate, shortDate } from '../shared/dates.ts';
import { STATUS_LABELS, STATUS_ORDER, STATUS_RULES } from '../shared/status.ts';
import type { BoardResponse, DeliverySummary, MetaResponse, Role, Status } from '../shared/types.ts';
import { getJson } from './api.ts';
import { DeliveryActions } from './DeliveryActions.tsx';
import { Loading } from './Loading.tsx';
import { href, useLoad } from './hooks.ts';
import { DeliveryStatus } from './statusUi.tsx';
import { Alert } from './ui/components/Alert/Alert';
import { Button } from './ui/components/Button/Button';
import { EmptyState } from './ui/components/EmptyState/EmptyState';
import { Select } from './ui/components/Select/Select';
import { TextField } from './ui/components/TextField/TextField';

const ROLE_NOTES: Record<Role, string> = {
  receiving: 'Mark deliveries arrived, short or damaged as trucks come in.',
  buyer: 'Record vendor confirmations, change expected dates and flag deliveries at risk.',
  manager: 'You can see the board and add notes on a delivery. Changes are made by receiving leads and buyers.',
};

interface Props {
  role: Role;
  meta: MetaResponse;
  warehouseId: string;
  onWarehouseChange: (id: string) => void;
  date: string;
  onDateChange: (date: string) => void;
}

export function TodayBoard({ role, meta, warehouseId, onWarehouseChange, date, onDateChange }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const board = useLoad(
    () => getJson<BoardResponse>(`/deliveries?warehouse=${encodeURIComponent(warehouseId)}&date=${date}`, role),
    `${role}|${warehouseId}|${date}`,
  );
  const warehouse = meta.warehouses.find((w) => w.id === warehouseId) ?? meta.warehouses[0];
  const isToday = date === meta.today;

  useEffect(() => {
    document.title = `${isToday ? 'Today' : shortDate(date)} at ${warehouse.name} · Delivery tracker`;
  }, [date, isToday, warehouse.name]);

  const data = board.data;
  const groups = STATUS_ORDER.map((status) => ({
    status,
    items: (data?.deliveries ?? []).filter((d) => d.status === status),
  }));

  return (
    <>
      <div className="page-head">
        <h1 ref={heading} tabIndex={-1}>
          {isToday ? 'Today' : shortDate(date)} at {warehouse.name}
        </h1>
        <p className="muted">
          {isToday ? `${shortDate(date)}, the demo's "today".` : `Showing ${shortDate(date)}.`} {ROLE_NOTES[role]}
        </p>
      </div>

      <form className="board-controls panel" aria-label="Board settings" onSubmit={(e) => e.preventDefault()}>
        <Select
          label="Warehouse"
          options={meta.warehouses.map((w) => ({ value: w.id, label: `${w.name}` }))}
          value={warehouseId}
          onChange={(e) => onWarehouseChange(e.target.value)}
        />
        <TextField
          label="Date"
          type="date"
          value={date}
          onChange={(e) => {
            if (isIsoDate(e.target.value)) onDateChange(e.target.value);
          }}
        />
        {!isToday && (
          <div className="board-controls__today">
            <Button onClick={() => onDateChange(meta.today)}>Back to today</Button>
          </div>
        )}
      </form>

      {board.state === 'error' && (
        <Alert tone="error" title="The board didn't load." action={<Button onClick={() => void board.reload()}>Try again</Button>}>
          {board.error}
        </Alert>
      )}

      {board.state === 'loading' && !data && (
        <Loading>Loading deliveries…</Loading>
      )}

      {data && (
        <>
          <ul className="summary" aria-label="Count by status">
            {groups.map((g) => (
              <li key={g.status} className={`summary__item summary__item--${g.status}`}>
                <a href={`#group-${g.status}`} onClick={(e) => jump(e, `group-${g.status}`)}>
                  <span className="summary__count">{g.items.length}</span> {STATUS_LABELS[g.status]}
                </a>
              </li>
            ))}
          </ul>

          {data.deliveries.length === 0 ? (
            <EmptyState headingLevel={2} title={`No deliveries expected at ${warehouse.name} on ${shortDate(date)}.`}>
              <p>Try another date or warehouse.</p>
            </EmptyState>
          ) : (
            <div className="groups" aria-busy={board.state === 'loading' || undefined}>
              {groups.map((g) => (
                <Group key={g.status} status={g.status} items={g.items} role={role} onChanged={board.reload} boardDate={date} today={data.today} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

function jump(e: React.MouseEvent, id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  el.focus();
  el.scrollIntoView({ block: 'start' });
}

function Group({
  status,
  items,
  role,
  onChanged,
  boardDate,
  today,
}: {
  status: Status;
  items: DeliverySummary[];
  role: Role;
  onChanged: () => Promise<void>;
  boardDate: string;
  today: string;
}) {
  const headingId = `group-${status}`;
  return (
    <section className={`group group--${status}`} aria-labelledby={headingId}>
      <div className="group__head">
        <h2 id={headingId} tabIndex={-1}>
          {STATUS_LABELS[status]} <span className="group__count">({items.length})</span>
        </h2>
        <p className="group__rule">{STATUS_RULES[status]}</p>
      </div>
      {items.length === 0 ? (
        <p className="group__none">None.</p>
      ) : (
        <ul className="cards">
          {items.map((d) => (
            <li key={d.id} className="card">
              <DeliveryCard delivery={d} role={role} onChanged={onChanged} boardDate={boardDate} today={today} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DeliveryCard({
  delivery,
  role,
  onChanged,
  boardDate,
  today,
}: {
  delivery: DeliverySummary;
  role: Role;
  onChanged: () => Promise<void>;
  boardDate: string;
  today: string;
}) {
  return (
    <article aria-labelledby={`delivery-${delivery.id}`}>
      <div className="card__top">
        <DeliveryStatus status={delivery.status} />
        <span className="card__po">{delivery.poNumber}</span>
      </div>
      <h3 className="card__vendor">
        <a id={`delivery-${delivery.id}`} href={href({ page: 'delivery', id: delivery.id })}>
          {delivery.vendor.name}
        </a>
      </h3>
      <p className="card__reason">{delivery.reason}</p>
      {delivery.flagNote && !delivery.arrivedAt && <p className="card__note">“{delivery.flagNote}”</p>}
      <p className="card__meta">
        {delivery.itemsSummary}
        {delivery.expectedDate !== boardDate && delivery.status !== 'late' && <> · Expected {shortDate(delivery.expectedDate)}</>}
      </p>
      <DeliveryActions delivery={delivery} role={role} today={today} onDone={onChanged} />
    </article>
  );
}
