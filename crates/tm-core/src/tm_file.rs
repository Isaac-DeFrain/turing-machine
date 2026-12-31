use std::collections::HashMap;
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
        return Err(TmError::TmManifest("`rules` path must be non-empty".into()));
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

pub fn load_from_tm_str(manifest_text: &str, base_dir: &Path) -> Result<Machine> {
    let manifest = parse_tm_str(manifest_text)?;
    load_from_tm_manifest(&manifest, &|rel| {
        let path = resolve_relative_path(base_dir, rel);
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
    let manifest = parse_tm_str(manifest_text)?;
    let files = pull_manifest_referenced_into_virtual(&manifest, &base_dir, files);
    let read_virtual = |relative_path: &str| lookup_virtual_file(&files, relative_path, &base_dir);
    let rules_csv = read_virtual(&manifest.rules)?;

    match &manifest.init {
        TmInitRef::Inline(config) => machine_from_rules_and_inline_init(&rules_csv, config),
        TmInitRef::Path(init_rel) => {
            let init_text = read_virtual(init_rel)?;
            machine_from_rules_init_text(&rules_csv, init_rel, &init_text)
        }
    }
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
    let rules = read_file(&manifest.rules)?;
    match &manifest.init {
        TmInitRef::Inline(config) => machine_from_rules_and_inline_init(&rules, config),
        TmInitRef::Path(init_rel) => {
            let init_text = read_file(init_rel)?;
            machine_from_rules_init_text(&rules, init_rel, &init_text)
        }
    }
}

fn machine_from_rules_and_inline_init(rules: &str, config: &InitConfig) -> Result<Machine> {
    let table = parse_rules_csv(rules)?;
    Machine::from_table_and_init(table, config)
}

fn machine_from_rules_init_text(rules: &str, init_rel: &str, init_text: &str) -> Result<Machine> {
    let format = InitFormat::from_path(Path::new(init_rel))?;
    let table = parse_rules_csv(rules)?;
    let config = parse_init_str(init_text, format)?;
    Machine::from_table_and_init(table, &config)
}

fn register_virtual_file(files: &mut HashMap<String, String>, path: &str, text: &str) {
    let norm = path.replace('\\', "/");
    files.insert(norm.clone(), text.to_string());
    if let Some(base) = Path::new(&norm)
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|base| *base != norm)
    {
        files.insert(base.to_string(), text.to_string());
    }
}

/// Map uploaded companions onto manifest-relative virtual paths (mirrors the web loader).
fn pull_manifest_referenced_into_virtual(
    manifest: &TmFile,
    manifest_base: &Path,
    files: &HashMap<String, String>,
) -> HashMap<String, String> {
    let mut next = files.clone();
    let mut pull_ref = |relative_path: &str| {
        let Ok(text) = lookup_virtual_file(files, relative_path, manifest_base) else {
            return;
        };
        let resolved = resolve_relative_path(manifest_base, relative_path);

        if let Some(key) = path_lookup_key(&resolved) {
            register_virtual_file(&mut next, &key, &text);
        }

        register_virtual_file(&mut next, &relative_path.replace('\\', "/"), &text);
    };

    pull_ref(&manifest.rules);
    if let TmInitRef::Path(init_rel) = &manifest.init {
        pull_ref(init_rel);
    }

    next
}

fn lookup_virtual_file(
    files: &HashMap<String, String>,
    relative_path: &str,
    manifest_base: &Path,
) -> Result<String> {
    let resolved = resolve_relative_path(manifest_base, relative_path);
    if let Some(key) = path_lookup_key(&resolved) {
        if let Some(text) = files.get(&key) {
            return Ok(text.clone());
        }

        if let Some(text) = files_by_path_suffix(files, &key) {
            return Ok(text);
        }
    }

    if let Some(text) = files.get(relative_path) {
        return Ok(text.clone());
    }

    if let Some(name) = Path::new(relative_path)
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|name| files.contains_key(*name))
    {
        return Ok(files[name].clone());
    }

    for (key, text) in files {
        if key.ends_with(&format!("/{relative_path}"))
            || key.ends_with(&format!("\\{relative_path}"))
        {
            return Ok(text.clone());
        }

        if let Some(resolved_key) = path_lookup_key(&resolved) {
            if key == &resolved_key
                || key.ends_with(&format!("/{resolved_key}"))
                || key.ends_with(&format!("\\{resolved_key}"))
            {
                return Ok(text.clone());
            }
        }
    }

    let mut keys: Vec<_> = files.keys().map(String::as_str).collect();
    keys.sort_unstable();

    Err(TmError::TmManifest(format!(
        "missing file for path {relative_path:?} relative to manifest directory (upload the referenced rules/init files)"
    )))
}

fn path_lookup_key(path: &Path) -> Option<String> {
    let file_name = path.file_name()?.to_str()?;
    let parent = path.parent().and_then(|parent_dir| {
        let parent = parent_dir.to_str()?;
        if parent.is_empty() || parent == "." {
            None
        } else {
            Some(parent.replace('\\', "/"))
        }
    });

    Some(match parent {
        None => file_name.to_string(),
        Some(parent_dir) => format!("{parent_dir}/{file_name}"),
    })
}

fn files_by_path_suffix(files: &HashMap<String, String>, key: &str) -> Option<String> {
    let key_norm = key.replace('\\', "/");
    for (map_key, text) in files {
        let map_norm = map_key.replace('\\', "/");
        if map_norm == key_norm || map_norm.ends_with(&format!("/{key_norm}")) {
            return Some(text.clone());
        }
    }

    None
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

    const INIT_PATH: &str = "init.yaml";
    const RULES_PATH: &str = "rules.csv";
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
        assert_eq!(tm.rules, RULES_PATH.to_string());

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
        assert_eq!(tm.rules, RULES_PATH.to_string());
        assert_eq!(tm.init, TmInitRef::Path(INIT_PATH.into()));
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
    fn path_lookup_key_uses_parent_dir_and_filename() {
        assert_eq!(
            path_lookup_key(Path::new("rules.csv")).as_deref(),
            Some("rules.csv")
        );
        assert_eq!(
            path_lookup_key(Path::new("examples/busy_beaver_3/rules.csv")).as_deref(),
            Some("examples/busy_beaver_3/rules.csv")
        );
        assert_eq!(
            path_lookup_key(&resolve_relative_path(
                Path::new("examples/busy_beaver_3"),
                "./rules.csv",
            ))
            .as_deref(),
            Some("examples/busy_beaver_3/rules.csv")
        );
    }

    #[test]
    fn resolve_relative_dotted_and_plain_rules_path_equivalent() {
        let base = Path::new("examples/busy_beaver_3");
        assert_eq!(
            resolve_relative_path(base, "./rules.csv"),
            resolve_relative_path(base, "rules.csv"),
        );
        assert_eq!(
            resolve_relative_path(base, "./rules.csv"),
            Path::new("examples/busy_beaver_3/rules.csv"),
        );

        let bare = Path::new(".");
        assert_eq!(
            resolve_relative_path(bare, "./rules.csv"),
            resolve_relative_path(bare, "rules.csv"),
        );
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
    fn pull_maps_basename_uploads_onto_manifest_relative_paths() {
        const RULES: &str = "head,a,b,c\n0,1|R|b,1|R|c,1|R|a\n1,0|L|b,0|L|c,0|R|a\n";
        const INIT: &str = "state: a\ntape: \"1\"\n";
        let manifest = parse_tm_str(BINARY_ADD_TM_INIT_PATH).unwrap();
        let mut files = HashMap::new();
        files.insert(RULES_PATH.into(), RULES.into());
        files.insert(INIT_PATH.into(), INIT.into());

        let pulled = pull_manifest_referenced_into_virtual(&manifest, Path::new("machine"), &files);
        assert_eq!(pulled["machine/rules.csv"], RULES);
        assert_eq!(pulled["machine/init.yaml"], INIT);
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

    #[test]
    fn virtual_load_dotted_and_plain_rules_path_equivalent() {
        const INIT: &str = r#"
  state: "A"
  tape:
    left:
      repeat: "0"
    right:
      repeat: "1"
"#;
        const TM_DOTTED: &str = "rules: ./rules.csv\ninit:";
        const TM_PLAIN: &str = "rules: rules.csv\ninit:";
        let tm_dotted = format!("{TM_DOTTED}{INIT}");
        let tm_plain = format!("{TM_PLAIN}{INIT}");
        const RULES: &str = include_str!("../../../examples/busy_beaver_3/rules.csv");
        let mut files = HashMap::new();
        files.insert("examples/busy_beaver_3/rules.csv".into(), RULES.into());
        let manifest_path = "examples/busy_beaver_3/busy_beaver_3.tm";

        let dotted = load_from_tm_str_with_files(&tm_dotted, manifest_path, &files)
            .expect("dotted rules path");
        let plain = load_from_tm_str_with_files(&tm_plain, manifest_path, &files)
            .expect("plain rules path");

        assert_eq!(dotted.state, plain.state);
        assert_eq!(dotted.head, plain.head);
        assert_eq!(dotted.step_count, plain.step_count);
    }
}
