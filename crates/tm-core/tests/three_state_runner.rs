use tm_core::{load_from_strings, InitFormat, StepResult, DEFAULT_BLANK_SYMBOL};

const RULES: &str = "read,1,2,3\na,b|R|2,,\nb,c|R|3,c|R|3,\n";

const INIT: &str = r#"
state: "1"
tape: "ab"
"#;

#[test]
fn runs_two_steps_then_halts() {
    let mut machine = load_from_strings(RULES, INIT, InitFormat::Yaml).expect("load");
    assert_eq!(machine.tape_string(0, 1), "ab");

    match machine.step() {
        StepResult::Applied {
            write,
            head_after,
            next_state,
            ..
        } => {
            assert_eq!(write, 'b');
            assert_eq!(head_after, 1);
            assert_eq!(next_state, 2);
        }
        _ => panic!("step 1"),
    }

    assert_eq!(machine.tape_string(0, 1), "bb");

    match machine.step() {
        StepResult::Applied {
            write,
            head_after,
            next_state,
            ..
        } => {
            assert_eq!(write, 'c');
            assert_eq!(head_after, 2);
            assert_eq!(next_state, 3);
        }
        _ => panic!("step 2"),
    }

    assert_eq!(
        machine.tape_string(0, 2),
        format!("bc{}", DEFAULT_BLANK_SYMBOL)
    );
    assert!(machine.is_halted());
    assert_eq!(machine.step_count, 2);
}
