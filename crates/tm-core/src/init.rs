use std::fs;
use std::path::Path;

use serde::Deserialize;

use crate::csv::parse_rules_csv;
use crate::error::{Result, TmError};
use crate::machine::Machine;
use crate::tape_init::TapeInit;
use crate::types::Sym;

/// Initial state from init YAML/JSON: a rules-table label as text or as a number (`1` → `"1"`).
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(untagged)]
pub enum InitState {
    String(String),
    Int(i64),
}

impl InitState {
    pub fn label(&self) -> String {
        match self {
            InitState::String(s) => s.trim().to_string(),
            InitState::Int(n) => n.to_string(),
        }
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct InitConfig {
    pub state: InitState,
    #[serde(deserialize_with = "crate::tape_init::serde_field::deserialize")]
    pub tape: TapeInit,
    #[serde(default = "default_blank")]
    pub blank: String,
}

/// Blank tape symbol used when init YAML/JSON omits `blank`.
pub const DEFAULT_BLANK_SYMBOL: char = '-';

fn default_blank() -> String {
    DEFAULT_BLANK_SYMBOL.to_string()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InitFormat {
    Yaml,
    Json,
}

impl InitFormat {
    pub fn from_path(path: &Path) -> Result<Self> {
        match path
            .extension()
            .and_then(|e| e.to_str())
            .map(str::to_ascii_lowercase)
        {
            Some(ext) if ext == "yaml" || ext == "yml" => Ok(Self::Yaml),
            Some(ext) if ext == "json" => Ok(Self::Json),
            other => Err(TmError::InitExtension {
                path: path.to_path_buf(),
                ext: other.unwrap_or_else(|| "(none)".into()),
            }),
        }
    }
}

pub fn parse_init_str(s: &str, format: InitFormat) -> Result<InitConfig> {
    let config: InitConfig = match format {
        InitFormat::Yaml => serde_yaml::from_str(s).map_err(|e| TmError::Init(e.to_string()))?,
        InitFormat::Json => serde_json::from_str(s).map_err(|e| TmError::Init(e.to_string()))?,
    };

    validate_init_config(&config)?;
    Ok(config)
}

pub(crate) fn validate_init_config(config: &InitConfig) -> Result<()> {
    crate::state_map::validate_state_label(&config.state.label())
        .map_err(|e| TmError::Init(e.to_string()))?;
    Sym::parse_one(&config.blank, "blank").map_err(TmError::Init)?;
    Ok(())
}

pub fn load_from_paths(rules: &Path, init: &Path) -> Result<Machine> {
    let rules_text = fs::read_to_string(rules).map_err(|source| TmError::Io {
        path: rules.to_path_buf(),
        source,
    })?;
    let init_text = fs::read_to_string(init).map_err(|source| TmError::Io {
        path: init.to_path_buf(),
        source,
    })?;

    let format = InitFormat::from_path(init)?;
    load_from_strings(&rules_text, &init_text, format)
}

pub fn load_from_strings(rules_csv: &str, init_str: &str, format: InitFormat) -> Result<Machine> {
    let table = parse_rules_csv(rules_csv)?;
    let config = parse_init_str(init_str, format)?;
    Machine::from_table_and_init(table, &config)
}

pub fn detect_init_format_heuristic(s: &str) -> Result<InitFormat> {
    let trimmed = s.trim_start();
    if trimmed.starts_with('{') {
        return Ok(InitFormat::Json);
    }

    if trimmed.starts_with("state:") || trimmed.contains('\n') {
        return Ok(InitFormat::Yaml);
    }

    Err(TmError::Init(
        "ambiguous init text: use explicit InitFormat or a .json/.yaml file".into(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_blank_is_underscore() {
        let yaml = "state: \"1\"\ntape: \"1011\"\n";
        let cfg = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        assert_eq!(cfg.blank, default_blank());
    }

    #[test]
    fn yaml_and_json_equivalent() {
        let yaml = "state: \"1\"\ntape: \"1011\"\n";
        let json = r#"{"state":"1","tape":"1011"}"#;
        let from_yaml = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        let from_json = parse_init_str(json, InitFormat::Json).unwrap();
        assert_eq!(from_yaml, from_json);
    }

    #[test]
    fn rejects_multi_char_blank() {
        let yaml = "state: \"1\"\ntape: \"a\"\nblank: \"__\"\n";
        let err = parse_init_str(yaml, InitFormat::Yaml).unwrap_err();
        let TmError::Init(msg) = err else {
            panic!("expected init error");
        };
        assert!(msg.contains("expected one character"), "{msg}");
    }

    #[test]
    fn state_accepts_int_label() {
        let yaml = "state: 1\ntape: \"1011\"\n";
        let json = r#"{"state":1,"tape":"1011"}"#;
        let from_yaml = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        let from_json = parse_init_str(json, InitFormat::Json).unwrap();

        assert_eq!(from_yaml.state, InitState::Int(1));
        assert_eq!(from_json.state, InitState::Int(1));
        assert_eq!(from_yaml.state.label(), "1");
    }
}
