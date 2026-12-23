import { useState } from 'react';
import { canRecord, type ActionKind } from '../shared/permissions.ts';
import { DAMAGED_REASONS, DATE_CHANGE_REASONS, SHORT_REASONS } from '../shared/reasons.ts';
import type { EventBody } from '../shared/schemas.ts';
import { addDays, shortDate } from '../shared/dates.ts';
import type { DeliverySummary, Role } from '../shared/types.ts';
import { ApiError, recordEvent } from './api.ts';
import { PhotoField } from './PhotoField.tsx';
import { Button } from './ui/components/Button/Button';
import { Dialog } from './ui/components/Dialog/Dialog';
import { RadioGroup } from './ui/components/RadioGroup/RadioGroup';
import { TextArea, TextField } from './ui/components/TextField/TextField';
import { useToast } from './ui/components/Toast/Toast';
import { focusById } from './ui/lib/focus';

type DialogKind = 'problem' | 'date' | 'flag' | null;

const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));

interface Props {
  delivery: DeliverySummary;
  role: Role;
  /** Called after a write succeeds, with the id to focus once the page has reloaded. */
  onDone: () => Promise<void> | void;
  /** Where focus goes after the list reloads. Defaults to the delivery's own link. */
  focusTargetId?: string;
}

/**
 * The quick actions for one delivery. Only actions the role may take are
 * drawn here, to keep the dock screen short; the Worker checks the role
 * again on every write.
 */
export function DeliveryActions({ delivery, role, onDone, focusTargetId }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState<ActionKind | null>(null);
  const [open, setOpen] = useState<DialogKind>(null);
  const can = (kind: ActionKind) => canRecord(role, kind).allowed;
  const name = delivery.vendor.name;
  const arrived = Boolean(delivery.arrivedAt);
  // The board repeats these buttons on every card, so each one also names its delivery.
  // The PO number is there because one vendor can have two deliveries on a day.
  const forDelivery = <span className="visually-hidden"> for {name}, {delivery.poNumber}</span>;

  async function send(body: EventBody, done: string): Promise<string | null> {
    setBusy(body.kind);
    try {
      await recordEvent(delivery.id, role, body);
      setOpen(null);
      toast.show(`${done}: ${name}, ${delivery.poNumber}`);
      await onDone();
      window.setTimeout(() => focusById(focusTargetId ?? `delivery-${delivery.id}`), 0);
      return null;
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.';
      toast.show(message, { tone: 'error' });
      return message;
    } finally {
      setBusy(null);
    }
  }

  const buttons = [];
  if (!arrived && can('arrived')) {
    buttons.push(
      <Button key="arrived" variant="primary" loading={busy === 'arrived'} onClick={() => send({ kind: 'arrived' }, 'Marked arrived')}>
        Mark arrived{forDelivery}
      </Button>,
    );
  }
  if (can('short') && !(delivery.short && delivery.damaged)) {
    buttons.push(
      <Button key="problem" onClick={() => setOpen('problem')}>
        {arrived ? 'Report short or damaged' : 'Mark short or damaged'}{forDelivery}
      </Button>,
    );
  }
  if (!arrived && !delivery.confirmedAt && can('confirmed')) {
    buttons.push(
      <Button key="confirm" variant="primary" loading={busy === 'confirmed'} onClick={() => send({ kind: 'confirmed' }, 'Confirmation recorded')}>
        Record confirmation{forDelivery}
      </Button>,
    );
  }
  if (!arrived && can('date_changed')) {
    buttons.push(
      <Button key="date" onClick={() => setOpen('date')}>
        Change date{forDelivery}
      </Button>,
    );
  }
  if (!arrived && !delivery.flagged && can('flagged')) {
    buttons.push(
      <Button key="flag" onClick={() => setOpen('flag')}>
        Flag at risk{forDelivery}
      </Button>,
    );
  }
  if (delivery.flagged && can('unflagged')) {
    buttons.push(
      <Button key="unflag" loading={busy === 'unflagged'} onClick={() => send({ kind: 'unflagged' }, 'Flag removed')}>
        Remove flag{forDelivery}
      </Button>,
    );
  }

  if (buttons.length === 0) return null;

  return (
    <>
      <div className="actions">{buttons}</div>
      {/* Only the dialogs this role can use are in the page at all. */}
      {can('short') && <ProblemDialog open={open === 'problem'} delivery={delivery} onClose={() => setOpen(null)} send={send} busy={busy} />}
      {can('date_changed') && <DateDialog open={open === 'date'} delivery={delivery} onClose={() => setOpen(null)} send={send} busy={busy} />}
      {can('flagged') && <FlagDialog open={open === 'flag'} delivery={delivery} onClose={() => setOpen(null)} send={send} busy={busy} />}
    </>
  );
}

interface DialogProps {
  open: boolean;
  delivery: DeliverySummary;
  onClose: () => void;
  send: (body: EventBody, done: string) => Promise<string | null>;
  busy: ActionKind | null;
}

/** Mark short or damaged: one choice, one reason, an optional note and image. Built to take under 30 seconds. */
function ProblemDialog({ open, delivery, onClose, send, busy }: DialogProps) {
  const [kind, setKind] = useState<'short' | 'damaged'>(delivery.short ? 'damaged' : 'short');
  const [reason, setReason] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | undefined>();
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasons = kind === 'short' ? SHORT_REASONS : DAMAGED_REASONS;
  const firstReasonId = `problem-reason-${delivery.id}`;

  async function submit() {
    if (preparing) return; // the image is still being read
    if (!reason) {
      setError('Choose a reason.');
      focusById(firstReasonId);
      return;
    }
    const body = { kind, reason, note: note.trim() || undefined, photo } as EventBody;
    const failed = await send(body, kind === 'short' ? 'Marked short' : 'Marked damaged');
    if (!failed) {
      setReason(undefined);
      setNote('');
      setPhoto(undefined);
      setError(null);
    }
  }

  const kindOptions = [
    { value: 'short', label: 'Short' },
    { value: 'damaged', label: 'Damaged' },
  ].filter((o) => !(o.value === 'short' && delivery.short) && !(o.value === 'damaged' && delivery.damaged));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`What's wrong with ${delivery.vendor.name}?`}
      description={`${delivery.poNumber}. ${delivery.arrivedAt ? '' : 'This also marks it arrived.'}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy === kind || preparing} onClick={submit}>
            {kind === 'short' ? 'Mark short' : 'Mark damaged'}
          </Button>
        </>
      }
    >
      <form
        className="dialog-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <RadioGroup
          legend="Problem"
          inline
          options={kindOptions}
          value={kind}
          onChange={(v) => {
            setKind(v as 'short' | 'damaged');
            setReason(undefined);
          }}
        />
        <RadioGroup
          id={firstReasonId}
          legend="Reason"
          options={options(reasons)}
          value={reason}
          onChange={(v) => {
            setReason(v);
            setError(null);
          }}
          error={error ?? undefined}
          required
        />
        <TextArea label="Note" optional rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} />
        <PhotoField value={photo} onChange={setPhoto} busy={preparing} onBusyChange={setPreparing} />
      </form>
    </Dialog>
  );
}

function DateDialog({ open, delivery, onClose, send, busy }: DialogProps) {
  const [date, setDate] = useState(addDays(delivery.expectedDate, 1));
  const [reason, setReason] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ date?: string; reason?: string }>({});
  const dateId = `date-new-${delivery.id}`;
  const reasonId = `date-reason-${delivery.id}`;

  async function submit() {
    const next: typeof errors = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = 'Enter the new expected date.';
    else if (date === delivery.expectedDate) next.date = 'Pick a different date from the current one.';
    if (!reason) next.reason = 'Choose a reason.';
    setErrors(next);
    if (next.date) return void focusById(dateId);
    if (next.reason) return void focusById(reasonId);
    await send(
      { kind: 'date_changed', newDate: date, reason: reason as keyof typeof DATE_CHANGE_REASONS, note: note.trim() || undefined },
      `Expected date changed to ${shortDate(date)}`,
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Change expected date"
      description={`${delivery.vendor.name}, ${delivery.poNumber}. Now expected ${shortDate(delivery.expectedDate)}.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy === 'date_changed'} onClick={submit}>
            Change date
          </Button>
        </>
      }
    >
      <form
        className="dialog-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <TextField id={dateId} label="New expected date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        <RadioGroup id={reasonId} legend="Reason" options={options(DATE_CHANGE_REASONS)} value={reason} onChange={setReason} error={errors.reason} required />
        <TextArea label="Note" optional rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} />
      </form>
    </Dialog>
  );
}

function FlagDialog({ open, delivery, onClose, send, busy }: DialogProps) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const noteId = `flag-note-${delivery.id}`;

  async function submit() {
    if (!note.trim()) {
      setError('Say what you heard, so the dock knows why.');
      return void focusById(noteId);
    }
    const failed = await send({ kind: 'flagged', note: note.trim() }, 'Flagged at risk');
    if (!failed) setNote('');
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Flag at risk"
      description={`${delivery.vendor.name}, ${delivery.poNumber}. The board will show it as at risk until the flag is removed.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy === 'flagged'} onClick={submit}>
            Flag at risk
          </Button>
        </>
      }
    >
      <form
        className="dialog-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <TextArea
          id={noteId}
          label="What did you hear?"
          required
          rows={3}
          maxLength={280}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setError(undefined);
          }}
          error={error}
        />
      </form>
    </Dialog>
  );
}
