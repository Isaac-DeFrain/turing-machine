//! Browser WASM bindings for [`tm_core::Machine`].

use std::collections::HashMap;

use tm_core::{
    load_from_strings, load_from_tm_str_with_files, parse_tm_str, InitFormat, Machine, Result,
    StepResult, TmError, TmInitRef,
};
use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
pub fn wasm_start() {
    #[cfg(feature = "console_error_panic_hook")]
    console_error_panic_hook::set_once();

    let _ = console_log::init_with_level(log::Level::Debug);
}

enum LoadSource {
    InitRules {
        rules_csv: String,
        init_str: String,
        init_format: InitFormat,
    },
    Tm {
        manifest: String,
        manifest_path: String,
        files_json: String,
    },
}

fn js_err(err: TmError) -> JsValue {
    JsValue::from_str(&err.to_string())
}

fn parse_init_format(s: &str) -> std::result::Result<InitFormat, JsValue> {
    match s.trim().to_ascii_lowercase().as_str() {
        "yaml" | "yml" => Ok(InitFormat::Yaml),
        "json" => Ok(InitFormat::Json),
        _ => Err(JsValue::from_str(
            "init_format must be \"yaml\", \"yml\", or \"json\"",
        )),
    }
}

fn machine_from_strings(rules_csv: &str, init_str: &str, format: InitFormat) -> Result<Machine> {
    load_from_strings(rules_csv, init_str, format)
}

fn machine_from_tm(
    manifest: &str,
    manifest_path: &str,
    files_json: &str,
) -> std::result::Result<Machine, JsValue> {
    let files: HashMap<String, String> = serde_json::from_str(files_json)
        .map_err(|e| JsValue::from_str(&format!("invalid files JSON: {e}")))?;
    load_from_tm_str_with_files(manifest, manifest_path, &files).map_err(js_err)
}

fn rebuild_machine(source: &LoadSource) -> std::result::Result<Machine, JsValue> {
    match source {
        LoadSource::InitRules {
            rules_csv,
            init_str,
            init_format,
        } => machine_from_strings(rules_csv, init_str, *init_format).map_err(js_err),
        LoadSource::Tm {
            manifest,
            manifest_path,
            files_json,
        } => machine_from_tm(manifest, manifest_path, files_json),
    }
}

fn snapshot_json(machine: &Machine) -> Result<String> {
    serde_json::to_string(&machine.snapshot()).map_err(|e| TmError::Init(e.to_string()))
}

fn step_json(machine: &mut Machine) -> Result<String> {
    let result = machine.step();
    serde_json::to_string(&result).map_err(|e| TmError::Init(e.to_string()))
}

fn dot_string(machine: &Machine) -> Result<String> {
    let mut buf = Vec::new();
    machine.write_dot(&mut buf)?;
    String::from_utf8(buf).map_err(|e| TmError::Init(e.to_string()))
}

fn dot_with_ids_string(machine: &Machine) -> Result<String> {
    let mut buf = Vec::new();
    machine.write_dot_with_ids(&mut buf)?;
    String::from_utf8(buf).map_err(|e| TmError::Init(e.to_string()))
}

/// Live machine plus source text for [`WasmMachine::reset`].
#[wasm_bindgen]
pub struct WasmMachine {
    machine: Machine,
    source: LoadSource,
}

#[wasm_bindgen]
impl WasmMachine {
    #[wasm_bindgen(constructor)]
    pub fn new(
        rules_csv: &str,
        init_str: &str,
        init_format: &str,
    ) -> std::result::Result<WasmMachine, JsValue> {
        let format = parse_init_format(init_format)?;
        let machine = machine_from_strings(rules_csv, init_str, format).map_err(js_err)?;
        Ok(Self {
            machine,
            source: LoadSource::InitRules {
                rules_csv: rules_csv.to_string(),
                init_str: init_str.to_string(),
                init_format: format,
            },
        })
    }

    /// Build from a `.tm` manifest plus JSON map of path/basename → file text.
    ///
    /// `manifest_path` is the manifest file path (e.g. from a file picker); rules and init paths
    /// in the manifest resolve relative to its directory.
    #[wasm_bindgen(js_name = fromTm)]
    pub fn from_tm(
        manifest: &str,
        manifest_path: &str,
        files_json: &str,
    ) -> std::result::Result<WasmMachine, JsValue> {
        let machine = machine_from_tm(manifest, manifest_path, files_json)?;
        Ok(Self {
            machine,
            source: LoadSource::Tm {
                manifest: manifest.to_string(),
                manifest_path: manifest_path.to_string(),
                files_json: files_json.to_string(),
            },
        })
    }

    /// One transition; returns JSON [`StepResult`].
    pub fn step(&mut self) -> std::result::Result<String, JsValue> {
        step_json(&mut self.machine).map_err(js_err)
    }

    /// Current [`Snapshot`] as JSON.
    pub fn snapshot(&self) -> std::result::Result<String, JsValue> {
        snapshot_json(&self.machine).map_err(js_err)
    }

    /// Graphviz DOT for the current machine (initial state + symbol under head).
    pub fn dot(&self) -> std::result::Result<String, JsValue> {
        dot_string(&self.machine).map_err(js_err)
    }

    /// DOT with stable `id` attributes on states and transitions (for SVG highlighting).
    #[wasm_bindgen(js_name = dotWithIds)]
    pub fn dot_with_ids(&self) -> std::result::Result<String, JsValue> {
        dot_with_ids_string(&self.machine).map_err(js_err)
    }

    /// Tape symbols from `left` through `right` inclusive (head-centered UI window).
    pub fn tape_render(&self, left: i32, right: i32) -> String {
        self.machine.tape_string(left, right)
    }

    /// Reverses one applied step using JSON from a prior [`Self::step`] call.
    pub fn undo(&mut self, step_json: &str) -> std::result::Result<(), JsValue> {
        let step: StepResult = serde_json::from_str(step_json)
            .map_err(|e| JsValue::from_str(&format!("invalid step JSON: {e}")))?;
        self.machine.undo(&step).map_err(js_err)
    }

    /// Rules table as JSON ([`SymbolStateTable`]).
    pub fn symbol_state_table(&self) -> std::result::Result<String, JsValue> {
        let table = self.machine.table.symbol_state_table();
        serde_json::to_string(&table).map_err(|e| js_err(TmError::Init(e.to_string())))
    }

    /// Rebuild from the same source passed to the constructor.
    pub fn reset(&mut self) -> std::result::Result<(), JsValue> {
        self.machine = rebuild_machine(&self.source)?;
        Ok(())
    }
}

/// JSON `{ "rules": "rules.csv", "init": { "inline": true } | { "inline": false, "path": "init.yaml" } }`.
#[wasm_bindgen(js_name = parseTmRequirements)]
pub fn parse_tm_requirements(manifest: &str) -> std::result::Result<String, JsValue> {
    let tm = parse_tm_str(manifest).map_err(js_err)?;
    let init = match tm.init {
        TmInitRef::Inline(_) => serde_json::json!({ "inline": true }),
        TmInitRef::Path(path) => serde_json::json!({ "inline": false, "path": path }),
    };

    let out = serde_json::json!({ "rules": tm.rules, "init": init });
    serde_json::to_string(&out).map_err(|e| js_err(TmError::Init(e.to_string())))
}

/// Crate version string for packaging checks.
#[wasm_bindgen]
pub fn version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    const RULES: &str = include_str!("../../../examples/binary_add/rules.csv");
    const INIT: &str = include_str!("../../../examples/binary_add/init.yaml");
    const TM: &str = include_str!("../../../examples/binary_add/binary_add.tm");

    #[test]
    fn wasm_api_roundtrip_binary_add() {
        let mut m = WasmMachine::new(RULES, INIT, "yaml").expect("init");
        let snap: serde_json::Value =
            serde_json::from_str(&m.snapshot().expect("snap")).expect("json");

        assert_eq!(snap["state"], "a");
        assert_eq!(snap["halted"], false);

        let step: serde_json::Value = serde_json::from_str(&m.step().expect("step")).expect("json");
        assert_eq!(step["kind"], "applied");

        let dot = m.dot().expect("dot");
        assert!(dot.contains("digraph tm"));

        let snap_before: serde_json::Value =
            serde_json::from_str(&m.snapshot().expect("snap")).expect("json");
        let step_json = m.step().expect("step");
        m.undo(&step_json).expect("undo");
        let snap_after: serde_json::Value =
            serde_json::from_str(&m.snapshot().expect("snap")).expect("json");
        assert_eq!(snap_before, snap_after);

        let grid = m.symbol_state_table().expect("grid");
        assert!(grid.contains("\"states\""));
    }

    #[test]
    fn from_tm_with_virtual_files() {
        let files = serde_json::json!({ "rules.csv": RULES }).to_string();
        let m = WasmMachine::from_tm(TM, "binary_add.tm", &files).expect("from tm");
        let snap: serde_json::Value =
            serde_json::from_str(&m.snapshot().expect("snap")).expect("json");
        assert_eq!(snap["state"], "a");
    }
}
