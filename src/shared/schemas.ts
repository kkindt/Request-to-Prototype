import { z } from 'zod';
import { isIsoDate } from './dates.ts';
import { MAX_PHOTO_BASE64 } from './photo.ts';
import { DAMAGED_REASONS, DATE_CHANGE_REASONS, SHORT_REASONS } from './reasons.ts';

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

const note = z.string().trim().max(280, 'Keep notes to 280 characters.');
const requiredNote = note.min(1, 'Add a note.');
const isoDate = z.string().refine(isIsoDate, 'Use a date like 2026-12-17.');

/** A JPEG as base64. Every JPEG starts with the bytes FF D8 FF, which is "/9j/" in base64. */
const photo = z
  .string()
  .max(MAX_PHOTO_BASE64, 'That photo is too large.')
  .regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/, 'Send the photo as a JPEG.');

/** Why a delivery came late, from the same list as date changes. Always optional: the dock may not know. */
const lateReason = z.enum(keys(DATE_CHANGE_REASONS));

/** Request bodies for POST /api/deliveries/:id/events. One shape per kind. */
export const eventBodySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('arrived'), lateReason: lateReason.optional() }).strict(),
  z.object({ kind: z.literal('short'), reason: z.enum(keys(SHORT_REASONS)), lateReason: lateReason.optional(), note: note.optional(), photo: photo.optional() }).strict(),
  z.object({ kind: z.literal('damaged'), reason: z.enum(keys(DAMAGED_REASONS)), lateReason: lateReason.optional(), note: note.optional(), photo: photo.optional() }).strict(),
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

/** Body for POST /api/deliveries/:id/undo: the `undo` id the API gave for the last change. */
export const undoBodySchema = z.object({ eventId: z.number().int().positive() }).strict();

export const boardQuerySchema = z.object({
  warehouse: z.string().min(1).max(40),
  date: isoDate.optional(),
});

export const scorecardQuerySchema = z.object({
  weeks: z.coerce.number().int().min(1).max(26).default(8),
});
