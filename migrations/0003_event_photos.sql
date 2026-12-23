-- An optional photo on a short or damaged event. Kept apart from
-- delivery_events so reading a history never loads image data.

CREATE TABLE event_photos (
  event_id INTEGER PRIMARY KEY REFERENCES delivery_events(id),
  visitor_id TEXT NOT NULL,  -- random id of the browser that added it; only that browser gets it back
  jpeg_base64 TEXT NOT NULL
);
