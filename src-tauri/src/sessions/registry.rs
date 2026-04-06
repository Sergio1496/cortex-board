use super::types::{SessionResult, SessionSummary};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Serialize, Deserialize, Default, Clone)]
pub struct Registry {
    #[serde(default)]
    pub sessions: Vec<SessionSummary>,
}

pub struct RegistryState {
    pub path: PathBuf,
    pub inner: Mutex<Registry>,
}

impl RegistryState {
    pub fn load(path: PathBuf) -> SessionResult<Self> {
        let registry = if path.exists() {
            let bytes = std::fs::read(&path)?;
            serde_json::from_slice::<Registry>(&bytes).unwrap_or_default()
        } else {
            Registry::default()
        };
        Ok(Self {
            path,
            inner: Mutex::new(registry),
        })
    }

    pub fn snapshot(&self) -> Registry {
        self.inner.lock().unwrap().clone()
    }

    pub fn with_mut<F, R>(&self, f: F) -> SessionResult<R>
    where
        F: FnOnce(&mut Registry) -> R,
    {
        let result = {
            let mut guard = self.inner.lock().unwrap();
            f(&mut guard)
        };
        self.persist()?;
        Ok(result)
    }

    fn persist(&self) -> SessionResult<()> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let snapshot = self.inner.lock().unwrap().clone();
        let bytes = serde_json::to_vec_pretty(&snapshot)?;
        let tmp = self.path.with_extension("json.tmp");
        std::fs::write(&tmp, &bytes)?;
        std::fs::rename(&tmp, &self.path)?;
        Ok(())
    }

    pub fn find(&self, id: &str) -> Option<SessionSummary> {
        self.inner
            .lock()
            .unwrap()
            .sessions
            .iter()
            .find(|s| s.id == id)
            .cloned()
    }

    pub fn has_folder(&self, folder_path: &str) -> bool {
        let normalized = normalize_path(folder_path);
        self.inner
            .lock()
            .unwrap()
            .sessions
            .iter()
            .any(|s| normalize_path(&s.folder_path) == normalized)
    }

    pub fn touch_last_opened(&self, id: &str) -> SessionResult<()> {
        let now = now_ts();
        self.with_mut(|r| {
            if let Some(s) = r.sessions.iter_mut().find(|s| s.id == id) {
                s.last_opened_at = now;
            }
        })
    }
}

pub fn now_ts() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub fn normalize_path(p: &str) -> String {
    let normalized = p.replace('\\', "/");
    let trimmed = normalized.trim_end_matches('/');
    trimmed.to_lowercase()
}

pub fn ensure_registry_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("registry.json")
}
