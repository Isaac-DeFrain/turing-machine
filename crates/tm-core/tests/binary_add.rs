use tm_core::{load_from_paths, load_from_strings, InitFormat, StepResult};

const RULES: &str = include_str!("../../../examples/binary_add/rules.csv");
const INIT_YAML: &str = include_str!("../../../examples/binary_add/init.yaml");
const INIT_JSON: &str = include_str!("../../../examples/binary_add/init.json");

#[test]
fn loads_yaml_and_json_init() {
    let from_yaml = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("yaml load");
    let from_json = load_from_strings(RULES, INIT_JSON, InitFormat::Json).expect("json load");

    assert_eq!(from_yaml.state, 1);
    assert_eq!(from_json.state, 1);
    assert_eq!(from_yaml.snapshot(), from_json.snapshot());
}

#[test]
fn loads_from_example_paths() {
    let rules = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../examples/binary_add/rules.csv");
    let init = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../examples/binary_add/init.yaml");
    let machine = load_from_paths(&rules, &init).expect("paths");
    assert_eq!(machine.state, 1);
    assert_eq!(machine.head, 0);
}

/// Three-state example: first step moves left into blank; second step halts.
#[test]
fn binary_add_halts_after_one_step() {
    let mut machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");

    match machine.step() {
        StepResult::Applied {
            head,
            direction,
            next_state,
            head_after,
            ..
        } => {
            assert_eq!(head, '1');
            assert_eq!(direction, tm_core::Direction::L);
            assert_eq!(next_state, 2);
            assert_eq!(head_after, -1);
        }
        StepResult::Halted { .. } => panic!("expected first step to apply"),
    }

    assert!(machine.is_halted());
    match machine.step() {
        StepResult::Halted {
            state,
            head,
            symbol,
        } => {
            assert_eq!(state, 2);
            assert_eq!(head, -1);
            assert_eq!(symbol, '_');
        }
        StepResult::Applied { .. } => panic!("expected halt on blank"),
    }
}
