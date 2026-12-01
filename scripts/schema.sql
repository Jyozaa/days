CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 date TEXT NOT NULL,
 title TEXT NOT NULL,
 description TEXT,
 url TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);
CREATE TABLE IF NOT EXISTS login_attempts (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL);

-- Additive media migration. Existing events are never rewritten.
CREATE TABLE IF NOT EXISTS event_media (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 media_type TEXT NOT NULL CHECK(media_type IN ('image','video')),
 url TEXT NOT NULL,
 storage_id TEXT,
 alt TEXT NOT NULL DEFAULT '',
 display_order INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_media_event ON event_media(event_id,display_order);
-- Registry of server-authorised uploads. Only this registry can authorise deletion.
CREATE TABLE IF NOT EXISTS blob_uploads (
 storage_id TEXT PRIMARY KEY,
 media_type TEXT NOT NULL,
 mime TEXT NOT NULL,
 size INTEGER NOT NULL,
 url TEXT,
 state TEXT NOT NULL DEFAULT 'pending',
 created_at INTEGER NOT NULL
);
