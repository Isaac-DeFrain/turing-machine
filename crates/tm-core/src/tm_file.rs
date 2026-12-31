use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

use log::debug;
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
    debug!("load .tm from path: {}", path.display());
    let text = fs::read_to_string(path).map_err(|source| TmError::Io {
        path: path.to_path_buf(),
        source,
    })?;
    let base = path.parent().unwrap_or_else(|| Path::new("."));
    debug!("manifest base directory: {}", base.display());
    load_from_tm_str(&text, base)
}

/// Resolve paths relative to `base_dir` (usually the directory containing the `.tm` file).
pub fn load_from_tm_str(manifest_text: &str, base_dir: &Path) -> Result<Machine> {
    let manifest = parse_tm_str(manifest_text)?;
    debug!(
        "manifest references rules={} init={:?} base={}",
        manifest.rules,
        manifest.init,
        base_dir.display()
    );
    load_from_tm_manifest(&manifest, &|rel| {
        let path = resolve_relative_path(base_dir, rel);
        debug!(
            "read manifest-relative file: rel={} base={} resolved={}",
            rel,
            base_dir.display(),
            path.display()
        );
        fs::read_to_string(&path).map_err(|source| TmError::Io {
            path: path.clone(),
            source,
        })
    })
}

/// Load a manifest using in-memory file contents keyed by path or basename (for browser uploads).
///
/// `manifest_path` is the path to the `.tm` file (as from a file picker); `rules` and external
/// `init` paths in the manifest are resolved relative to its parent directory.
pub fn load_from_tm_str_with_files(
    manifest_text: &str,
    manifest_path: &str,
    files: &HashMap<String, String>,
) -> Result<Machine> {
    let base_dir = manifest_base_dir(manifest_path);
    debug!(
        "load .tm from virtual files: manifest_path={} base={} virtual_file_count={}",
        manifest_path,
        base_dir.display(),
        files.len()
    );
    let manifest = parse_tm_str(manifest_text)?;
    debug!(
        "manifest references rules={} init={:?}",
        manifest.rules, manifest.init
    );
    load_from_tm_manifest(&manifest, &|rel| lookup_virtual_file(files, rel, &base_dir))
}

fn manifest_base_dir(manifest_path: &str) -> PathBuf {
    if manifest_path.trim().is_empty() {
        return PathBuf::from(".");
    }

    Path::new(manifest_path)
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."))
        .to_path_buf()
}

fn load_from_tm_manifest(
    manifest: &TmFile,
    read_file: &impl Fn(&str) -> Result<String>,
) -> Result<Machine> {
    let rules_text = read_file(&manifest.rules)?;
    match &manifest.init {
        TmInitRef::Inline(config) => {
            let table = parse_rules_csv(&rules_text)?;
            Machine::from_table_and_init(table, config)
        }
        TmInitRef::Path(init_rel) => {
            let init_text = read_file(init_rel)?;
            let format = InitFormat::from_path(Path::new(init_rel))?;
            let table = parse_rules_csv(&rules_text)?;
            let config = parse_init_str(&init_text, format)?;
            Machine::from_table_and_init(table, &config)
        }
    }
}

fn lookup_virtual_file(
    files: &HashMap<String, String>,
    rel: &str,
    manifest_base: &Path,
) -> Result<String> {
    let resolved = resolve_relative_path(manifest_base, rel);
    debug!(
        "lookup virtual file: rel={} base={} resolved={}",
        rel,
        manifest_base.display(),
        resolved.display()
    );

    if let Some(text) = files.get(rel) {
        debug!("virtual file match: strategy=exact_key rel={}", rel);
        return Ok(text.clone());
    }

    if let Some(key) = path_lookup_key(&resolved) {
        if let Some(text) = files.get(&key) {
            debug!("virtual file match: strategy=resolved_key key={}", key);
            return Ok(text.clone());
        }
    }

    if let Some(name) = Path::new(rel)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|name| files.contains_key(*name))
    {
        debug!("virtual file match: strategy=basename name={}", name);
        return Ok(files[name].clone());
    }

    for (key, text) in files {
        if key.ends_with(&format!("/{rel}")) || key.ends_with(&format!("\\{rel}")) {
            debug!("virtual file match: strategy=suffix_rel key={}", key);
            return Ok(text.clone());
        }

        if let Some(resolved_key) = path_lookup_key(&resolved) {
            if key == &resolved_key
                || key.ends_with(&format!("/{resolved_key}"))
                || key.ends_with(&format!("\\{resolved_key}"))
            {
                debug!("virtual file match: strategy=suffix_resolved key={}", key);
                return Ok(text.clone());
            }
        }
    }

    let mut keys: Vec<_> = files.keys().map(String::as_str).collect();
    keys.sort_unstable();

    debug!("virtual file miss; available keys={:?}", keys);
    Err(TmError::TmManifest(format!(
        "missing file for path {rel:?} relative to manifest directory (upload the referenced rules/init files)"
    )))
}

fn path_lookup_key(path: &Path) -> Option<String> {
    path.to_str().map(str::to_string)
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

    #[test]
    fn loads_tm_with_virtual_rules_file() {
        const RULES: &str = "head,a,b,c\n0,1|R|b,1|R|c,1|R|a\n1,0|L|b,0|L|c,0|R|a\n";
        let mut files = HashMap::new();
        files.insert("rules.csv".into(), RULES.into());

        let machine = load_from_tm_str_with_files(BINARY_ADD_TM_INLINE, "binary_add.tm", &files)
            .expect("load");
        assert_eq!(machine.state, 1);
        assert_eq!(machine.head, 0);
    }

    #[test]
    fn loads_tm_with_paths_relative_to_manifest_dir() {
        const RULES: &str = "head,a,b,c\n0,1|R|b,1|R|c,1|R|a\n1,0|L|b,0|L|c,0|R|a\n";
        let mut files = HashMap::new();
        files.insert("examples/binary_add/rules.csv".into(), RULES.into());

        let machine = load_from_tm_str_with_files(
            BINARY_ADD_TM_INLINE,
            "examples/binary_add/binary_add.tm",
            &files,
        )
        .expect("load");
        assert_eq!(machine.state, 1);
        assert_eq!(machine.head, 0);
    }

    #[test]
    fn loads_busy_beaver_example_tm_with_dotted_rules_path() {
        let tm_path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../examples/busy_beaver_3/busy_beaver_3.tm");
        let machine = load_from_tm_path(&tm_path).expect("load .tm");
        assert_eq!(machine.head, 0);
    }

    #[test]
    fn loads_busy_beaver_tm_with_virtual_rules_file() {
        const TM: &str = include_str!("../../../examples/busy_beaver_3/busy_beaver_3.tm");
        const RULES: &str = include_str!("../../../examples/busy_beaver_3/rules.csv");
        let mut files = HashMap::new();
        files.insert("rules.csv".into(), RULES.into());

        load_from_tm_str_with_files(TM, "busy_beaver_3.tm", &files).expect("load");
    }
}
