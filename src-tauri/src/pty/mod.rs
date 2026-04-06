use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};

const LOG_MAX_SIZE: u64 = 512 * 1024; // 512KB
const LOG_KEEP_SIZE: usize = 256 * 1024; // keep last 256KB on truncate

#[derive(Serialize, Deserialize, Clone)]
pub struct PtyCreateOptions {
    pub id: String,
    pub rows: u16,
    pub cols: u16,
    pub cwd: Option<String>,
    #[serde(default)]
    pub shell: Option<String>,
    #[serde(default)]
    pub args: Option<Vec<String>>,
    #[serde(default, rename = "logPath")]
    pub log_path: Option<String>,
}

fn open_log_file(path: &str) -> Option<File> {
    let pb = PathBuf::from(path);
    if let Some(parent) = pb.parent() {
        std::fs::create_dir_all(parent).ok()?;
    }
    // Truncate if too large — keep last LOG_KEEP_SIZE bytes
    if let Ok(metadata) = std::fs::metadata(&pb) {
        if metadata.len() > LOG_MAX_SIZE {
            if let Ok(bytes) = std::fs::read(&pb) {
                let start = bytes.len().saturating_sub(LOG_KEEP_SIZE);
                // Try to advance to the next newline to avoid breaking ANSI sequences mid-stream
                let aligned_start = bytes[start..]
                    .iter()
                    .position(|&b| b == b'\n')
                    .map(|pos| start + pos + 1)
                    .unwrap_or(start);
                let _ = std::fs::write(&pb, &bytes[aligned_start..]);
            }
        }
    }
    OpenOptions::new().create(true).append(true).open(&pb).ok()
}

#[derive(Serialize, Deserialize, Clone)]
pub struct PtyResizeOptions {
    pub id: String,
    pub rows: u16,
    pub cols: u16,
}

struct PtySession {
    writer: Box<dyn Write + Send>,
    pair: portable_pty::PtyPair,
}

pub struct PtyManager {
    sessions: Mutex<HashMap<String, PtySession>>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self {
            sessions: Mutex::new(HashMap::new()),
        }
    }
}

#[tauri::command]
pub fn pty_create(
    app: AppHandle,
    state: tauri::State<'_, Arc<PtyManager>>,
    options: PtyCreateOptions,
) -> Result<(), String> {
    let pty_system = native_pty_system();

    let pair = pty_system
        .openpty(PtySize {
            rows: options.rows,
            cols: options.cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;

    let mut cmd = match &options.shell {
        Some(shell) if !shell.is_empty() => {
            let mut c = CommandBuilder::new(shell);
            if let Some(args) = &options.args {
                for a in args {
                    c.arg(a);
                }
            }
            c
        }
        _ => CommandBuilder::new_default_prog(),
    };
    if let Some(cwd) = &options.cwd {
        cmd.cwd(cwd);
    }

    let _child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;

    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;

    let id = options.id.clone();
    let event_name = format!("pty-data-{}", id);
    let app_clone = app.clone();

    let log_file = options
        .log_path
        .as_deref()
        .and_then(open_log_file)
        .map(|f| Arc::new(Mutex::new(f)));

    // Spawn reader thread
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => {
                    let _ = app_clone.emit(&format!("pty-exit-{}", id), ());
                    break;
                }
                Ok(n) => {
                    let chunk = &buf[..n];
                    if let Some(log) = &log_file {
                        if let Ok(mut f) = log.lock() {
                            let _ = f.write_all(chunk);
                        }
                    }
                    let data = String::from_utf8_lossy(chunk).to_string();
                    let _ = app_clone.emit(&event_name, data);
                }
                Err(_) => {
                    let _ = app_clone.emit(&format!("pty-exit-{}", id), ());
                    break;
                }
            }
        }
    });

    let session = PtySession { writer, pair };
    state
        .sessions
        .lock()
        .map_err(|e| e.to_string())?
        .insert(options.id, session);

    Ok(())
}

#[tauri::command]
pub fn pty_write(
    state: tauri::State<'_, Arc<PtyManager>>,
    id: String,
    data: String,
) -> Result<(), String> {
    let mut sessions = state.sessions.lock().map_err(|e| e.to_string())?;
    let session = sessions.get_mut(&id).ok_or("Session not found")?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| e.to_string())?;
    session.writer.flush().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn pty_resize(
    state: tauri::State<'_, Arc<PtyManager>>,
    options: PtyResizeOptions,
) -> Result<(), String> {
    let sessions = state.sessions.lock().map_err(|e| e.to_string())?;
    let session = sessions.get(&options.id).ok_or("Session not found")?;
    session
        .pair
        .master
        .resize(PtySize {
            rows: options.rows,
            cols: options.cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn pty_kill(state: tauri::State<'_, Arc<PtyManager>>, id: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock().map_err(|e| e.to_string())?;
    sessions.remove(&id);
    Ok(())
}
