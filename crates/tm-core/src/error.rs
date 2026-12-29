use std::path::PathBuf;

use thiserror::Error;

#[derive(Debug, Error)]
pub enum TmError {
    #[error("I/O error at {path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },

    #[error("rules CSV: {0}")]
    Csv(String),

    #[error("transition table: {0}")]
    Table(String),

    #[error("init config: {0}")]
    Init(String),

    #[error(".tm manifest: {0}")]
    TmManifest(String),

    #[error("unsupported init file extension `{ext}` for {path} (use .yaml, .yml, or .json)")]
    InitExtension { path: PathBuf, ext: String },

    #[error("failed writing output: {0}")]
    Output(#[from] std::io::Error),
}

pub type Result<T> = std::result::Result<T, TmError>;
