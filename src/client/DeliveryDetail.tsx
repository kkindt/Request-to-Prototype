import { useEffect, useRef, useState } from 'react';
import { shortDate, shortDateTime } from '../shared/dates.ts';
import { reasonLabel } from '../shared/reasons.ts';
import { confirmBy } from '../shared/status.ts';
import type { DeliveryDetail as Detail, DeliveryEvent, DeliveryLine, PhotoResponse, Role } from '../shared/types.ts';
import { ROLE_LABELS } from '../shared/types.ts';
import { PRIVATE_TEXT_HINT } from './privacy.ts';
import { ApiError, getJson, recordEvent } from './api.ts';
import { DeliveryActions, useUndo } from './DeliveryActions.tsx';
import { Loading } from './Loading.tsx';
import { href, useLoad } from './hooks.ts';
import { photoSrc } from './photo.ts';
import { DeliveryStatus } from './statusUi.tsx';
import { Alert } from './ui/components/Alert/Alert';
import { Button } from './ui/components/Button/Button';
import { DataTable, type Column } from './ui/components/DataTable/DataTable';
import { EmptyState } from './ui/components/EmptyState/EmptyState';
import { TextArea } from './ui/components/TextField/TextField';
import { useToast } from './ui/components/Toast/Toast';

const EVENT_TEXT: Record<DeliveryEvent['kind'], string> = {
  created: 'Order placed',
  confirmed: 'Vendor confirmed',
  date_changed: 'Expected date changed',
  arrived: 'Marked arrived',
  short: 'Marked short',
  damaged: 'Marked damaged',
  flagged: 'Flagged at risk',
  unflagged: 'Flag removed',
  note: 'Note',
  undone: 'Undid',
};

const lineColumns: Column<DeliveryLine>[] = [
  { id: 'item', header: 'Item', cell: (l) => l.item, rowHeader: true },
  { id: 'expected', header: 'Expected', cell: (l) => l.qtyExpected, align: 'end' },
  { id: 'received', header: 'Received', cell: (l) => (l.qtyReceived === null ? 'Not counted yet' : l.qtyReceived), align: 'end' },
];

export function DeliveryDetail({ id, role }: { id: string; role: Role }) {
  const detail = useLoad(() => getJson<Detail>(`/deliveries/${encodeURIComponent(id)}`, role), `${role}|${id}`);
  const heading = useRef<HTMLHeadingElement>(null);
  const undo = useUndo(role);
  const [undoing, setUndoing] = useState(false);
  const d = detail.data;

  useEffect(() => {
    if (d) document.title = `${d.vendor.name}, ${d.poNumber} · Delivery tracker`;
  }, [d]);

  const back = (
    <p className="back">
      <a href={href({ page: 'today' })}>Back to the board</a>
    </p>
  );

  if (detail.state === 'error' && !d) {
    return (
      <>
        {back}
        <h1 className="visually-hidden" tabIndex={-1}>
          Delivery {id}
        </h1>
        <EmptyState kind="error" title="This delivery didn't load." headingLevel={2} action={<Button onClick={() => void detail.reload()}>Try again</Button>}>
          <p>{detail.error}</p>
        </EmptyState>
      </>
    );
  }
  if (!d) {
    return (
      <>
        {back}
        <Loading>Loading delivery…</Loading>
      </>
    );
  }

  const tz = d.warehouse.timeZone;
  return (
    <>
      {back}
      <div className="page-head">
        <h1 ref={heading} id={`detail-${d.id}`} tabIndex={-1}>
          {d.vendor.name}
        </h1>
        <p className="detail-status">
          <DeliveryStatus status={d.status} /> <span>{d.reason}</span>
        </p>
      </div>

      {detail.state === 'error' && <Alert tone="error" title="Couldn't refresh this delivery.">{detail.error}</Alert>}

      <div className="detail-grid">
        <section className="panel" aria-labelledby="facts-h">
          <h2 id="facts-h">Delivery</h2>
          <dl className="facts">
            <dt>Purchase order</dt>
            <dd>{d.poNumber}</dd>
            <dt>Warehouse</dt>
            <dd>{d.warehouse.name}</dd>
            <dt>Expected</dt>
            <dd>
              {shortDate(d.expectedDate)}
              {d.expectedDate !== d.originalExpectedDate && <> (first promised {shortDate(d.originalExpectedDate)})</>}
            </dd>
            <dt>Vendor confirmation</dt>
            <dd>{d.confirmedAt ? `Confirmed ${shortDateTime(d.confirmedAt, tz)}` : `Not yet. Due by ${shortDate(confirmBy(d.expectedDate))}`}</dd>
            <dt>Arrived</dt>
            <dd>{d.arrivedAt ? shortDateTime(d.arrivedAt, tz) : 'Not yet'}</dd>
            <dt>Vendor</dt>
            <dd>
              {d.vendor.category}
              {d.vendor.contact && <>, {d.vendor.contact}</>}
            </dd>
          </dl>
          <DeliveryActions delivery={d} role={role} today={d.today} onDone={detail.reload} focusTargetId={`detail-${d.id}`} />
        </section>

        <section className="panel" aria-labelledby="items-h">
          <h2 id="items-h">Items</h2>
          <DataTable caption={`Items on ${d.poNumber}`} captionHidden columns={lineColumns} rows={d.lines} getRowId={(l) => l.item} />
        </section>

        <section className="panel detail-grid__wide" aria-labelledby="history-h">
          <h2 id="history-h">History</h2>
          <ol className="timeline">
            {d.events.map((e) => (
              <li key={e.id} className={`timeline__item timeline__item--${e.kind}`}>
                <p className="timeline__what">
                  <strong>{EVENT_TEXT[e.kind]}</strong>
                  {e.kind === 'undone' && <>: {undoneBy(d.events, e.id)}</>}
                  {e.reason && (e.kind === 'arrived' ? <>. Late because: {reasonLabel(e.reason)}</> : <>: {reasonLabel(e.reason)}</>)}
                  {e.undoneBy !== null && <span className="muted"> (undone)</span>}
                </p>
                {e.detail && <p className="timeline__detail">{e.detail}</p>}
                {e.note && <p className="timeline__detail">{e.note}</p>}
                {e.noteHidden && (
                  <p className="timeline__detail muted">Text added. In this demo, only the browser that wrote it can see it.</p>
                )}
                {e.photo === 'visible' && <EventPhoto deliveryId={d.id} eventId={e.id} role={role} what={EVENT_TEXT[e.kind]} />}
                {e.photo === 'hidden' && (
                  <p className="timeline__detail muted">Image added. In this demo, only the browser that added it can see it.</p>
                )}
                <p className="timeline__when">
                  <time dateTime={e.at}>{shortDateTime(e.at, tz)}</time> · {e.actorRole === 'system' ? 'Purchasing system' : ROLE_LABELS[e.actorRole]}
                </p>
              </li>
            ))}
          </ol>
          {d.undo !== null && (
            <div className="undo-last">
              <Button
                loading={undoing}
                onClick={async () => {
                  setUndoing(true);
                  await undo(d, d.undo as number, `detail-${d.id}`);
                  setUndoing(false);
                }}
              >
                Undo last change
              </Button>
            </div>
          )}
          <NoteForm id={d.id} role={role} onDone={detail.reload} />
        </section>
      </div>
    </>
  );
}

/** What an undo took back, such as "Marked arrived, Marked short". */
function undoneBy(events: DeliveryEvent[], id: number): string {
  return events
    .filter((e) => e.undoneBy === id)
    .map((e) => EVENT_TEXT[e.kind])
    .join(', ');
}

function EventPhoto({ deliveryId, eventId, role, what }: { deliveryId: string; eventId: number; role: Role; what: string }) {
  const photo = useLoad(
    () => getJson<PhotoResponse>(`/deliveries/${encodeURIComponent(deliveryId)}/photos/${eventId}`, role),
    `${deliveryId}|${eventId}`,
  );
  if (photo.data) return <img className="photo" src={photoSrc(photo.data.jpeg)} alt={`Added with "${what}"`} />;
  return <p className="timeline__detail muted">{photo.state === 'error' ? "The image didn't load." : 'Loading image…'}</p>;
}

function NoteForm({ id, role, onDone }: { id: string; role: Role; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const fieldId = `note-${id}`;

  async function submit() {
    if (!note.trim()) {
      setError('Write a note first.');
      document.getElementById(fieldId)?.focus();
      return;
    }
    setBusy(true);
    try {
      await recordEvent(id, role, { kind: 'note', note: note.trim() });
      setNote('');
      toast.show('Note added');
      await onDone();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'The note was not saved. Try again.', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="note-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <TextArea
        id={fieldId}
        label="Add a note"
        hint={`${PRIVATE_TEXT_HINT} Up to 280 characters.`}
        rows={2}
        maxLength={280}
        value={note}
        error={error}
        onChange={(e) => {
          setNote(e.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" loading={busy}>
        Add note
      </Button>
    </form>
  );
}
