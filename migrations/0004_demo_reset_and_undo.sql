-- Lets the log rebuild a delivery (for undo and the nightly demo reset) and
-- keeps text typed by visitors apart from text the app or the seed wrote.

ALTER TABLE delivery_events ADD COLUMN is_seed INTEGER NOT NULL DEFAULT 0; -- 1 = part of the demo data, kept by the nightly reset
ALTER TABLE delivery_events ADD COLUMN visitor_id TEXT;  -- random id of the browser that recorded it
ALTER TABLE delivery_events ADD COLUMN note TEXT;        -- typed by a visitor; only sent back to visitor_id
ALTER TABLE delivery_events ADD COLUMN new_date TEXT;    -- date_changed only: the new expected date, YYYY-MM-DD
ALTER TABLE delivery_events ADD COLUMN undone_by INTEGER; -- id of the 'undone' event that took this one back

-- The seed (0002) wrote the first 981 events. A test checks this number.
UPDATE delivery_events SET is_seed = 1 WHERE id <= 981;

-- Date changes only said the new date in words: "Wed 16 Dec → Thu 17 Dec",
-- sometimes followed by ". " and a note. Store it as a date as well.
UPDATE delivery_events SET new_date = (
  SELECT CASE WHEN month IN ('Oct', 'Nov', 'Dec') THEN '2026-' ELSE '2027-' END
    || printf('%02d', (instr('JanFebMarAprMayJunJulAugSepOctNovDec', month) + 2) / 3)
    || '-' || printf('%02d', day)
  FROM (
    SELECT CAST(rest AS INTEGER) AS day, substr(rest, instr(rest, ' ') + 1, 3) AS month
    FROM (SELECT substr(detail, instr(detail, ' → ') + 7) AS rest)
  )
) WHERE kind = 'date_changed';

-- Move text that visitors typed before this change into the private column.
UPDATE delivery_events SET note = detail, detail = NULL WHERE is_seed = 0 AND kind <> 'date_changed';
UPDATE delivery_events
  SET note = substr(detail, instr(detail, '. ') + 2), detail = substr(detail, 1, instr(detail, '. ') - 1)
  WHERE is_seed = 0 AND kind = 'date_changed' AND instr(detail, '. ') > 0;
