use tm_core::{
    load_from_paths, load_from_strings, parse_init_str, Direction, InitFormat, StepResult,
    TapeInit, TapeLayout,
};

const RULES: &str = include_str!("../../../examples/rule_110/rules.csv");
const INIT_YAML: &str = include_str!("../../../examples/rule_110/init.yaml");
const INIT_JSON: &str = include_str!("../../../examples/rule_110/init.json");

#[test]
fn example_init_head_start_symbol_index_zero() {
    let cfg = parse_init_str(INIT_YAML, InitFormat::Yaml).expect("yaml parse");
    assert_eq!(
        cfg.tape,
        TapeInit {
            layout: TapeLayout::Repeat {
                left: String::new(),
                right: String::new(),
                repeat_left: Some("aacb".into()),
                repeat_right: Some("adccad".into()),
            },
        }
    );

    let machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");
    assert_eq!(machine.head, 0);
    assert_eq!(machine.tape.read(0).as_char(), 'a');
    assert_eq!(machine.tape.read(-1).as_char(), 'a');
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
    let rules =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/rule_110/rules.csv");
    let init =
        std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../examples/rule_110/init.yaml");
    let machine = load_from_paths(&rules, &init).expect("paths");
    assert_eq!(machine.state, 1);
    assert_eq!(machine.head, 0);
    assert!(!machine.is_halted());
}

#[test]
fn repeat_only_split_tape_at_head() {
    let machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");
    assert_eq!(machine.head, 0);
    assert_eq!(machine.tape_string(-4, 4), "bcaaadcca");
}

/// First steps of the rule 110 example (infinite repeat init); golden from `tm run --trace`.
#[test]
fn rule_110_first_six_steps() {
    let mut machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");

    let expected = [
        ('a', 'c', Direction::L, 1, -1),
        ('a', 'c', Direction::L, 1, -2),
        ('a', 'c', Direction::L, 1, -3),
        ('c', 'd', Direction::L, 1, -4),
        ('b', 'd', Direction::L, 2, -5),
        ('a', 'd', Direction::R, 1, -4),
    ];

    for (step, &(read, write, dir, next_state, head_after)) in expected.iter().enumerate() {
        match machine.step() {
            StepResult::Applied {
                head,
                write: w,
                direction,
                next_state: ns,
                head_after: ha,
                ..
            } => {
                assert_eq!(head, read, "step {}", step + 1);
                assert_eq!(w, write, "step {}", step + 1);
                assert_eq!(direction, dir, "step {}", step + 1);
                assert_eq!(ns, next_state, "step {}", step + 1);
                assert_eq!(ha, head_after, "step {}", step + 1);
            }
            StepResult::Halted { .. } => panic!("unexpected halt at step {}", step + 1),
        }
    }

    assert_eq!(machine.step_count, 6);
    assert!(!machine.is_halted());
}

#[test]
fn rule_110_runs_many_steps_without_halting() {
    let mut machine = load_from_strings(RULES, INIT_YAML, InitFormat::Yaml).expect("load");
    for _ in 0..500 {
        match machine.step() {
            StepResult::Applied { .. } => {}
            StepResult::Halted { .. } => panic!("halted early at step {}", machine.step_count),
        }
    }
    assert_eq!(machine.step_count, 500);
    assert!(!machine.is_halted());
}
