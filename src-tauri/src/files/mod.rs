use serde::Serialize;
use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum FileError {
    #[error("IO: {0}")]
    Io(#[from] std::io::Error),
    #[error("Path is not valid: {0}")]
    InvalidPath(String),
    #[error("Binary file (not supported in editor): {0}")]
    Binary(String),
}

impl serde::Serialize for FileError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
}

const MAX_TEXT_FILE_SIZE: u64 = 10 * 1024 * 1024; // 10 MB

#[tauri::command]
pub fn files_read(path: String) -> Result<String, FileError> {
    let pb = PathBuf::from(&path);
    if !pb.is_file() {
        return Err(FileError::InvalidPath(path));
    }
    let metadata = std::fs::metadata(&pb)?;
    if metadata.len() > MAX_TEXT_FILE_SIZE {
        return Err(FileError::Binary(format!("file too large: {}", path)));
    }
    let bytes = std::fs::read(&pb)?;
    // Heuristic: if the first chunk contains null bytes, treat as binary.
    if bytes.iter().take(8192).any(|b| *b == 0) {
        return Err(FileError::Binary(path));
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[tauri::command]
pub fn files_write(path: String, content: String) -> Result<(), FileError> {
    let pb = PathBuf::from(&path);
    if let Some(parent) = pb.parent() {
        std::fs::create_dir_all(parent)?;
    }
    std::fs::write(&pb, content.as_bytes())?;
    Ok(())
}

#[tauri::command]
pub fn files_delete(path: String) -> Result<(), FileError> {
    let pb = PathBuf::from(&path);
    if !pb.exists() {
        return Ok(());
    }
    if pb.is_file() {
        std::fs::remove_file(&pb)?;
        Ok(())
    } else {
        Err(FileError::InvalidPath(path))
    }
}

#[tauri::command]
pub fn files_list(dir: String) -> Result<Vec<FileEntry>, FileError> {
    let pb = PathBuf::from(&dir);
    if !pb.is_dir() {
        return Err(FileError::InvalidPath(dir));
    }
    let mut entries = Vec::new();
    for entry in std::fs::read_dir(&pb)? {
        let entry = entry?;
        let metadata = entry.metadata()?;
        let name = entry.file_name().to_string_lossy().into_owned();
        // Skip hidden files and our own cortex files from listing
        if name.starts_with('.') {
            continue;
        }
        entries.push(FileEntry {
            name,
            path: entry.path().to_string_lossy().into_owned(),
            is_dir: metadata.is_dir(),
            size: metadata.len(),
        });
    }
    // Dirs first, alphabetical
    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(entries)
}
