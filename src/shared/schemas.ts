import { z } from 'zod';
import { isIsoDate } from './dates.ts';
import { DAMAGED_REASONS, DATE_CHANGE_REASONS, SHORT_REASONS } from './reasons.ts';

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

const note = z.string().trim().max(280, 'Keep notes to 280 characters.');
const requiredNote = note.min(1, 'Add a note.');
const isoDate = z.string().refine(isIsoDate, 'Use a date like 2026-12-17.');

/** Request bodies for POST /api/deliveries/:id/events. One shape per kind. */
export const eventBodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('arrived') }).strict(),
  z.object({ kind: z.literal('short'), reason: z.enum(keys(SHORT_REASONS)), note: note.optional() }).strict(),
  z.object({ kind: z.literal('damaged'), reason: z.enum(keys(DAMAGED_REASONS)), note: note.optional() }).strict(),
  z.object({ kind: z.literal('confirmed') }).strict(),
  z
    .object({
      kind: z.literal('date_changed'),
      newDate: isoDate,
      reason: z.enum(keys(DATE_CHANGE_REASONS)),
      note: note.optional(),
    })
    .strict(),
  z.object({ kind: z.literal('flagged'), note: requiredNote }).strict(),
  z.object({ kind: z.literal('unflagged') }).strict(),
  z.object({ kind: z.literal('note'), note: requiredNote }).strict(),
]);

export type EventBody = z.infer<typeof eventBodySchema>;

export const boardQuerySchema = z.object({
  warehouse: z.string().min(1).max(40),
  date: isoDate.optional(),
});

export const scorecardQuerySchema = z.object({
  weeks: z.coerce.number().int().min(1).max(26).default(8),
});
