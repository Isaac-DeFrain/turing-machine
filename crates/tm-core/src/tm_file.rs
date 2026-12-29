use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::Deserialize;

use crate::csv::parse_rules_csv;
use crate::error::{Result, TmError};
use crate::init::{parse_init_str, validate_init_config, InitConfig, InitFormat};
use crate::machine::Machine;

/// YAML `.tm` manifest: `rules` (path to CSV) and `init` (inline config or path to init file).
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct TmFile {
    pub rules: String,
    pub init: TmInitRef,
}

/// Initial configuration inline in the manifest, or a path relative to the `.tm` file.
#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(untagged)]
pub enum TmInitRef {
    Inline(InitConfig),
    Path(String),
}

pub fn parse_tm_str(s: &str) -> Result<TmFile> {
    let manifest: TmFile =
        serde_yaml::from_str(s).map_err(|e| TmError::TmManifest(e.to_string()))?;

    validate_tm_file(&manifest)?;
    Ok(manifest)
}

fn validate_tm_file(manifest: &TmFile) -> Result<()> {
    if manifest.rules.trim().is_empty() {
        return Err(TmError::TmManifest(
            "`rules` must be a non-empty path".into(),
        ));
    }

    match &manifest.init {
        TmInitRef::Inline(config) => validate_init_config(config),
        TmInitRef::Path(path) => {
            if path.trim().is_empty() {
                return Err(TmError::TmManifest("`init` path must be non-empty".into()));
            }
            Ok(())
        }
    }
}

pub fn load_from_tm_path(path: &Path) -> Result<Machine> {
    let text = fs::read_to_string(path).map_err(|source| TmError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    let base = path.parent().unwrap_or_else(|| Path::new("."));
    load_from_tm_str(&text, base)
}

/// Resolve paths relative to `base_dir` (usually the directory containing the `.tm` file).
pub fn load_from_tm_str(manifest_text: &str, base_dir: &Path) -> Result<Machine> {
    let manifest = parse_tm_str(manifest_text)?;
    let rules_path = resolve_relative_path(base_dir, &manifest.rules);
    let rules_text = fs::read_to_string(&rules_path).map_err(|source| TmError::Io {
        path: rules_path,
        source,
    })?;

    match manifest.init {
        TmInitRef::Inline(config) => {
            let table = parse_rules_csv(&rules_text)?;
            Machine::from_table_and_init(table, &config)
        }
        TmInitRef::Path(init_rel) => {
            let init_path = resolve_relative_path(base_dir, &init_rel);
            let init_text = fs::read_to_string(&init_path).map_err(|source| TmError::Io {
                path: init_path.clone(),
                source,
            })?;
            let format = InitFormat::from_path(&init_path)?;
            let table = parse_rules_csv(&rules_text)?;
            let config = parse_init_str(&init_text, format)?;
            Machine::from_table_and_init(table, &config)
        }
    }
}

fn resolve_relative_path(base_dir: &Path, rel: &str) -> PathBuf {
    let rel_path = Path::new(rel);
    if rel_path.is_absolute() {
        return rel_path.to_path_buf();
    }

    let mut out = base_dir.to_path_buf();
    for component in rel_path.components() {
        match component {
            Component::CurDir => {}
            Component::Normal(part) => out.push(part),
            Component::ParentDir => {
                out.pop();
            }
            Component::RootDir | Component::Prefix(_) => out = rel_path.to_path_buf(),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tape_init::{TapeInit, TapeLayout};

    const BINARY_ADD_TM_INLINE: &str = r#"rules: rules.csv
init:
  state: "a"
  tape: "10|11"
"#;

    const BINARY_ADD_TM_INIT_PATH: &str = r#"rules: rules.csv
init: init.yaml
"#;

    #[test]
    fn parse_inline_init() {
        let tm = parse_tm_str(BINARY_ADD_TM_INLINE).unwrap();
        assert_eq!(tm.rules, "rules.csv");
        let TmInitRef::Inline(cfg) = tm.init else {
            panic!("expected inline init");
        };
        assert_eq!(cfg.state.label(), "a");
        assert_eq!(
            cfg.tape,
            TapeInit {
                layout: TapeLayout::Repeat {
                    left: "10".into(),
                    right: "11".into(),
                    repeat_left: None,
                    repeat_right: None,
                },
            }
        );
    }

    #[test]
    fn parse_init_path() {
        let tm = parse_tm_str(BINARY_ADD_TM_INIT_PATH).unwrap();
        assert_eq!(tm.rules, "rules.csv");
        assert_eq!(tm.init, TmInitRef::Path("init.yaml".into()));
    }

    #[test]
    fn rejects_empty_rules() {
        let err = parse_tm_str("rules: \"\"\ninit: init.yaml\n").unwrap_err();
        let TmError::TmManifest(msg) = err else {
            panic!("expected manifest error");
        };
        assert!(msg.contains("rules"), "{msg}");
    }

    #[test]
    fn loads_binary_add_example_tm() {
        let tm_path =
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/binary_add/binary_add.tm");
        let machine = load_from_tm_path(&tm_path).expect("load .tm");
        assert_eq!(machine.state, 1);
        assert_eq!(machine.head, 0);
    }

    #[test]
    fn resolve_relative_respects_parent() {
        let base = Path::new("/tmp/examples/binary_add");
        let resolved = resolve_relative_path(base, "../other/rules.csv");
        assert_eq!(resolved, Path::new("/tmp/examples/other/rules.csv"));
    }
}
