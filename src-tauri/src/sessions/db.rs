use super::types::{Bookmark, CanvasTile, Pan, RestoreState, SessionError, SessionResult};
use rusqlite::{params, Connection, OptionalExtension};
use std::path::{Path, PathBuf};

const SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tiles (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    width REAL NOT NULL,
    height REAL NOT NULL,
    z_index INTEGER NOT NULL,
    maximized INTEGER NOT NULL DEFAULT 0,
    restore_x REAL,
    restore_y REAL,
    restore_width REAL,
    restore_height REAL,
    state TEXT
);
CREATE TABLE IF NOT EXISTS bookmarks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    favicon TEXT,
    created_at INTEGER NOT NULL
);
"#;

pub fn session_db_path(folder: &Path) -> PathBuf {
    folder.join("session.db")
}

pub fn init_db(folder: &Path) -> SessionResult<()> {
    std::fs::create_dir_all(folder)?;
    let db_path = session_db_path(folder);
    let conn = Connection::open(&db_path)?;
    conn.execute_batch(SCHEMA)?;
    // Migration: ensure `state` column exists on existing databases
    let _ = conn.execute("ALTER TABLE tiles ADD COLUMN state TEXT", []);

    // Seed default meta values on first init
    conn.execute(
        "INSERT OR IGNORE INTO meta(key, value) VALUES ('pan_x', '0')",
        [],
    )?;
    conn.execute(
        "INSERT OR IGNORE INTO meta(key, value) VALUES ('pan_y', '0')",
        [],
    )?;
    conn.execute(
        "INSERT OR IGNORE INTO meta(key, value) VALUES ('zoom', '1')",
        [],
    )?;
    conn.execute(
        "INSERT OR IGNORE INTO meta(key, value) VALUES ('snap_to_grid', '1')",
        [],
    )?;
    Ok(())
}

fn open(folder: &Path) -> SessionResult<Connection> {
    let path = session_db_path(folder);
    if !path.exists() {
        return Err(SessionError::NotFound(path.display().to_string()));
    }
    let conn = Connection::open(&path)?;
    // Migration: ensure `state` column exists on older databases
    let _ = conn.execute("ALTER TABLE tiles ADD COLUMN state TEXT", []);
    Ok(conn)
}

fn read_meta_f64(conn: &Connection, key: &str, default: f64) -> SessionResult<f64> {
    let v: Option<String> = conn
        .query_row("SELECT value FROM meta WHERE key = ?1", params![key], |r| {
            r.get(0)
        })
        .optional()?;
    Ok(v.and_then(|s| s.parse().ok()).unwrap_or(default))
}

fn read_meta_bool(conn: &Connection, key: &str, default: bool) -> SessionResult<bool> {
    let v: Option<String> = conn
        .query_row("SELECT value FROM meta WHERE key = ?1", params![key], |r| {
            r.get(0)
        })
        .optional()?;
    Ok(v.map(|s| s == "1" || s == "true").unwrap_or(default))
}

pub fn load_canvas_state(folder: &Path) -> SessionResult<(Pan, f64, bool)> {
    let conn = open(folder)?;
    let pan_x = read_meta_f64(&conn, "pan_x", 0.0)?;
    let pan_y = read_meta_f64(&conn, "pan_y", 0.0)?;
    let zoom = read_meta_f64(&conn, "zoom", 1.0)?;
    let snap = read_meta_bool(&conn, "snap_to_grid", true)?;
    Ok((Pan { x: pan_x, y: pan_y }, zoom, snap))
}

pub fn save_canvas_state(
    folder: &Path,
    pan: Pan,
    zoom: f64,
    snap: bool,
) -> SessionResult<()> {
    let conn = open(folder)?;
    let mut stmt = conn.prepare(
        "INSERT INTO meta(key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )?;
    stmt.execute(params!["pan_x", pan.x.to_string()])?;
    stmt.execute(params!["pan_y", pan.y.to_string()])?;
    stmt.execute(params!["zoom", zoom.to_string()])?;
    stmt.execute(params!["snap_to_grid", if snap { "1" } else { "0" }])?;
    Ok(())
}

pub fn load_tiles(folder: &Path) -> SessionResult<Vec<CanvasTile>> {
    let conn = open(folder)?;
    let mut stmt = conn.prepare(
        "SELECT id, type, title, x, y, width, height, z_index, maximized,
                restore_x, restore_y, restore_width, restore_height, state
         FROM tiles ORDER BY z_index ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        let maximized: i64 = row.get(8)?;
        let rx: Option<f64> = row.get(9)?;
        let ry: Option<f64> = row.get(10)?;
        let rw: Option<f64> = row.get(11)?;
        let rh: Option<f64> = row.get(12)?;
        let state_json: Option<String> = row.get(13)?;
        let restore = match (rx, ry, rw, rh) {
            (Some(x), Some(y), Some(w), Some(h)) => Some(RestoreState {
                x,
                y,
                width: w,
                height: h,
            }),
            _ => None,
        };
        let state = state_json.and_then(|s| serde_json::from_str(&s).ok());
        Ok(CanvasTile {
            id: row.get(0)?,
            tile_type: row.get(1)?,
            title: row.get(2)?,
            x: row.get(3)?,
            y: row.get(4)?,
            width: row.get(5)?,
            height: row.get(6)?,
            z_index: row.get(7)?,
            maximized: if maximized != 0 { Some(true) } else { None },
            restore_state: restore,
            state,
        })
    })?;
    let mut tiles = Vec::new();
    for r in rows {
        tiles.push(r?);
    }
    Ok(tiles)
}

pub fn save_tile(folder: &Path, tile: &CanvasTile) -> SessionResult<()> {
    let conn = open(folder)?;
    let (rx, ry, rw, rh) = match &tile.restore_state {
        Some(r) => (Some(r.x), Some(r.y), Some(r.width), Some(r.height)),
        None => (None, None, None, None),
    };
    let maximized: i64 = if tile.maximized.unwrap_or(false) { 1 } else { 0 };
    let state_json: Option<String> = tile
        .state
        .as_ref()
        .map(|v| serde_json::to_string(v).unwrap_or_else(|_| "null".into()));
    conn.execute(
        "INSERT INTO tiles(id, type, title, x, y, width, height, z_index, maximized,
                           restore_x, restore_y, restore_width, restore_height, state)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
         ON CONFLICT(id) DO UPDATE SET
           type = excluded.type,
           title = excluded.title,
           x = excluded.x,
           y = excluded.y,
           width = excluded.width,
           height = excluded.height,
           z_index = excluded.z_index,
           maximized = excluded.maximized,
           restore_x = excluded.restore_x,
           restore_y = excluded.restore_y,
           restore_width = excluded.restore_width,
           restore_height = excluded.restore_height,
           state = excluded.state",
        params![
            tile.id,
            tile.tile_type,
            tile.title,
            tile.x,
            tile.y,
            tile.width,
            tile.height,
            tile.z_index,
            maximized,
            rx,
            ry,
            rw,
            rh,
            state_json
        ],
    )?;
    Ok(())
}

pub fn delete_tile(folder: &Path, tile_id: &str) -> SessionResult<()> {
    let conn = open(folder)?;
    conn.execute("DELETE FROM tiles WHERE id = ?1", params![tile_id])?;
    Ok(())
}

pub fn load_bookmarks(folder: &Path) -> SessionResult<Vec<Bookmark>> {
    let conn = open(folder)?;
    let mut stmt = conn.prepare(
        "SELECT id, title, url, favicon FROM bookmarks ORDER BY created_at ASC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(Bookmark {
            id: row.get(0)?,
            title: row.get(1)?,
            url: row.get(2)?,
            favicon: row.get(3)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

pub fn save_bookmark(folder: &Path, bookmark: &Bookmark) -> SessionResult<()> {
    let conn = open(folder)?;
    let now = chrono_ts();
    conn.execute(
        "INSERT INTO bookmarks(id, title, url, favicon, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           url = excluded.url,
           favicon = excluded.favicon",
        params![bookmark.id, bookmark.title, bookmark.url, bookmark.favicon, now],
    )?;
    Ok(())
}

pub fn delete_bookmark(folder: &Path, bookmark_id: &str) -> SessionResult<()> {
    let conn = open(folder)?;
    conn.execute("DELETE FROM bookmarks WHERE id = ?1", params![bookmark_id])?;
    Ok(())
}

fn chrono_ts() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}
