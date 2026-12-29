use tm_core::{
    load_from_paths, load_from_strings, parse_init_str, InitFormat, StepResult, TapeInit,
    TapeLayout,
};

const RULES: &str = include_str!("../../../examples/binary_add/rules.csv");
const INIT_YAML: &str = include_str!("../../../examples/binary_add/init.yaml");
const INIT_JSON: &str = include_str!("../../../examples/binary_add/init.json");

#[test]
fn example_init_head_start_symbol_places_head_at_index_zero() {
    let cfg = parse_init_str(INIT_YAML, InitFormat::Yaml).expect("yaml parse");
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

    let machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");
    assert_eq!(machine.head, 0);
    assert_eq!(machine.tape.read(0).as_char(), '1');
    assert_eq!(machine.tape.read(-1).as_char(), '0');
    assert_eq!(machine.tape.read(-2).as_char(), '1');
}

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

/// With `10|11`, the head starts on the right addend; the first step moves left into the left addend.
#[test]
fn binary_add_first_step_moves_into_left_addend() {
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

    assert!(!machine.is_halted());
    match machine.step() {
        StepResult::Applied {
            head,
            direction,
            next_state,
            head_after,
            ..
        } => {
            assert_eq!(head, '0');
            assert_eq!(direction, tm_core::Direction::R);
            assert_eq!(next_state, 3);
            assert_eq!(head_after, 0);
        }
        StepResult::Halted { .. } => panic!("expected second step to apply"),
    }
}

#[test]
fn undo_restores_initial_snapshot_after_many_steps() {
    let mut machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");
    let initial = machine.snapshot();
    let mut applied: Vec<StepResult> = Vec::new();

    for _ in 0..8 {
        let step = machine.step();
        if matches!(step, StepResult::Halted { .. }) {
            break;
        }
        applied.push(step);
    }

    assert!(!applied.is_empty());
    for step in applied.iter().rev() {
        machine.undo(step).expect("undo");
    }
    assert_eq!(machine.snapshot(), initial);
}

#[test]
fn undo_rejects_stale_step() {
    let mut machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");
    let step = machine.step();
    machine.step();
    assert!(machine.undo(&step).is_err());
}
