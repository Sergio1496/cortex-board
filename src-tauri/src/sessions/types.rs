use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SessionSummary {
    pub id: String,
    pub name: String,
    pub color: String,
    pub pinned: bool,
    pub folder_path: String,
    pub created_at: i64,
    pub last_opened_at: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CanvasTile {
    pub id: String,
    #[serde(rename = "type")]
    pub tile_type: String,
    pub title: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub z_index: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub maximized: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub restore_state: Option<RestoreState>,
    /// Per-tile runtime state (file path for editor, URL for browser, cwd for terminal, content for notes)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub state: Option<serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RestoreState {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Bookmark {
    pub id: String,
    pub title: String,
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub favicon: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Copy)]
pub struct Pan {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub name: String,
    pub color: String,
    pub pinned: bool,
    pub folder_path: String,
    pub created_at: i64,
    pub last_opened_at: i64,
    pub bookmarks: Vec<Bookmark>,
    pub tiles: Vec<CanvasTile>,
    pub pan: Pan,
    pub zoom: f64,
    pub snap_to_grid: bool,
}

#[derive(Debug, thiserror::Error)]
pub enum SessionError {
    #[error("IO: {0}")]
    Io(#[from] std::io::Error),
    #[error("SQLite: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("JSON: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Session not found: {0}")]
    NotFound(String),
    #[error("Duplicate folder: {0}")]
    DuplicateFolder(String),
    #[error("Invalid: {0}")]
    Invalid(String),
}

impl serde::Serialize for SessionError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}

pub type SessionResult<T> = Result<T, SessionError>;
