use super::db;
use super::manifest::{
    ensure_environment_dirs, read_manifest, remove_cortex_artifacts, write_manifest,
    write_readme, Manifest, MANIFEST_VERSION,
};
use super::registry::{now_ts, RegistryState};
use super::types::{
    Bookmark, CanvasTile, Pan, Session, SessionError, SessionResult, SessionSummary,
};
use std::path::PathBuf;
use tauri::State;

fn write_session_artifacts(folder: &std::path::Path, summary: &SessionSummary) -> SessionResult<()> {
    let manifest = Manifest {
        cortex_version: MANIFEST_VERSION,
        id: summary.id.clone(),
        name: summary.name.clone(),
        color: summary.color.clone(),
        pinned: summary.pinned,
        created_at: summary.created_at,
        last_opened_at: summary.last_opened_at,
    };
    write_manifest(folder, &manifest)?;
    ensure_environment_dirs(folder)?;
    write_readme(folder)?;
    Ok(())
}

#[tauri::command]
pub fn sessions_list(registry: State<'_, RegistryState>) -> SessionResult<Vec<SessionSummary>> {
    let mut list = registry.snapshot().sessions;
    // Pinned first, then most recently opened
    list.sort_by(|a, b| {
        b.pinned
            .cmp(&a.pinned)
            .then(b.last_opened_at.cmp(&a.last_opened_at))
    });
    Ok(list)
}

#[tauri::command]
pub fn sessions_create(
    registry: State<'_, RegistryState>,
    id: String,
    name: String,
    folder_path: String,
    color: String,
) -> SessionResult<Session> {
    if registry.has_folder(&folder_path) {
        return Err(SessionError::DuplicateFolder(folder_path));
    }
    if registry.find(&id).is_some() {
        return Err(SessionError::Invalid(format!("id already exists: {id}")));
    }

    let folder = PathBuf::from(&folder_path);
    if !folder.is_dir() {
        return Err(SessionError::Invalid(format!(
            "folder not found: {folder_path}"
        )));
    }

    db::init_db(&folder)?;

    let now = now_ts();
    let summary = SessionSummary {
        id: id.clone(),
        name: name.clone(),
        color: color.clone(),
        pinned: false,
        folder_path: folder_path.clone(),
        created_at: now,
        last_opened_at: now,
    };

    write_session_artifacts(&folder, &summary)?;
    registry.with_mut(|r| r.sessions.push(summary))?;

    let (pan, zoom, snap) = db::load_canvas_state(&folder)?;
    Ok(Session {
        id,
        name,
        color,
        pinned: false,
        folder_path,
        created_at: now,
        last_opened_at: now,
        bookmarks: vec![],
        tiles: vec![],
        pan,
        zoom,
        snap_to_grid: snap,
    })
}

#[tauri::command]
pub fn sessions_load(
    registry: State<'_, RegistryState>,
    id: String,
) -> SessionResult<Session> {
    sessions_load_inner(&registry, &id)
}

#[tauri::command]
pub fn sessions_delete(
    registry: State<'_, RegistryState>,
    id: String,
    delete_folder_data: bool,
) -> SessionResult<()> {
    let summary = registry
        .find(&id)
        .ok_or_else(|| SessionError::NotFound(id.clone()))?;

    registry.with_mut(|r| r.sessions.retain(|s| s.id != id))?;

    if delete_folder_data {
        let folder = PathBuf::from(&summary.folder_path);
        if folder.exists() {
            let _ = remove_cortex_artifacts(&folder);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn sessions_update_meta(
    registry: State<'_, RegistryState>,
    id: String,
    name: Option<String>,
    color: Option<String>,
    pinned: Option<bool>,
) -> SessionResult<SessionSummary> {
    let updated: SessionSummary = registry.with_mut(|r| {
        let s = r
            .sessions
            .iter_mut()
            .find(|s| s.id == id)
            .ok_or_else(|| SessionError::NotFound(id.clone()));
        match s {
            Ok(s) => {
                if let Some(n) = name {
                    s.name = n;
                }
                if let Some(c) = color {
                    s.color = c;
                }
                if let Some(p) = pinned {
                    s.pinned = p;
                }
                Ok(s.clone())
            }
            Err(e) => Err(e),
        }
    })??;

    // Mirror into manifest for portability
    let folder = PathBuf::from(&updated.folder_path);
    let _ = write_session_artifacts(&folder, &updated);

    Ok(updated)
}

#[tauri::command]
pub fn sessions_import(
    registry: State<'_, RegistryState>,
    folder_path: String,
) -> SessionResult<Session> {
    let folder = PathBuf::from(&folder_path);
    if !folder.is_dir() {
        return Err(SessionError::Invalid(format!(
            "folder not found: {folder_path}"
        )));
    }

    // If folder already registered, just load it
    if registry.has_folder(&folder_path) {
        let existing = registry
            .snapshot()
            .sessions
            .into_iter()
            .find(|s| s.folder_path == folder_path)
            .ok_or_else(|| SessionError::NotFound(folder_path.clone()))?;
        return sessions_load_inner(&registry, &existing.id);
    }

    // Read the manifest
    let manifest = read_manifest(&folder)?;

    // Reject if id collides with a different folder
    if registry.find(&manifest.id).is_some() {
        return Err(SessionError::Invalid(format!(
            "session id {} already exists in registry (delete the conflicting session first)",
            manifest.id
        )));
    }

    // Ensure DB exists (in case the folder has a manifest but no DB yet)
    db::init_db(&folder)?;

    let summary = SessionSummary {
        id: manifest.id.clone(),
        name: manifest.name,
        color: manifest.color,
        pinned: manifest.pinned,
        folder_path: folder_path.clone(),
        created_at: manifest.created_at,
        last_opened_at: now_ts(),
    };
    registry.with_mut(|r| r.sessions.push(summary))?;

    sessions_load_inner(&registry, &manifest.id)
}

fn sessions_load_inner(
    registry: &RegistryState,
    id: &str,
) -> SessionResult<Session> {
    let summary = registry
        .find(id)
        .ok_or_else(|| SessionError::NotFound(id.to_string()))?;
    let folder = PathBuf::from(&summary.folder_path);
    let (pan, zoom, snap) = db::load_canvas_state(&folder)?;
    let tiles = db::load_tiles(&folder)?;
    let bookmarks = db::load_bookmarks(&folder)?;

    registry.touch_last_opened(id)?;

    Ok(Session {
        id: summary.id,
        name: summary.name,
        color: summary.color,
        pinned: summary.pinned,
        folder_path: summary.folder_path,
        created_at: summary.created_at,
        last_opened_at: now_ts(),
        bookmarks,
        tiles,
        pan,
        zoom,
        snap_to_grid: snap,
    })
}

#[tauri::command]
pub fn sessions_save_canvas(
    registry: State<'_, RegistryState>,
    id: String,
    pan: Pan,
    zoom: f64,
    snap_to_grid: bool,
) -> SessionResult<()> {
    let summary = registry
        .find(&id)
        .ok_or_else(|| SessionError::NotFound(id.clone()))?;
    let folder = PathBuf::from(&summary.folder_path);
    db::save_canvas_state(&folder, pan, zoom, snap_to_grid)
}

#[tauri::command]
pub fn sessions_save_tile(
    registry: State<'_, RegistryState>,
    session_id: String,
    tile: CanvasTile,
) -> SessionResult<()> {
    let summary = registry
        .find(&session_id)
        .ok_or_else(|| SessionError::NotFound(session_id.clone()))?;
    let folder = PathBuf::from(&summary.folder_path);
    db::save_tile(&folder, &tile)
}

#[tauri::command]
pub fn sessions_delete_tile(
    registry: State<'_, RegistryState>,
    session_id: String,
    tile_id: String,
) -> SessionResult<()> {
    let summary = registry
        .find(&session_id)
        .ok_or_else(|| SessionError::NotFound(session_id.clone()))?;
    let folder = PathBuf::from(&summary.folder_path);
    db::delete_tile(&folder, &tile_id)
}

#[tauri::command]
pub fn sessions_save_bookmark(
    registry: State<'_, RegistryState>,
    session_id: String,
    bookmark: Bookmark,
) -> SessionResult<()> {
    let summary = registry
        .find(&session_id)
        .ok_or_else(|| SessionError::NotFound(session_id.clone()))?;
    let folder = PathBuf::from(&summary.folder_path);
    db::save_bookmark(&folder, &bookmark)
}

#[tauri::command]
pub fn sessions_delete_bookmark(
    registry: State<'_, RegistryState>,
    session_id: String,
    bookmark_id: String,
) -> SessionResult<()> {
    let summary = registry
        .find(&session_id)
        .ok_or_else(|| SessionError::NotFound(session_id.clone()))?;
    let folder = PathBuf::from(&summary.folder_path);
    db::delete_bookmark(&folder, &bookmark_id)
}
