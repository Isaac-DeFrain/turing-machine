//! [`proptest`] strategies for [`crate::Tape`], init layouts, and related types.

use proptest::prelude::*;
use proptest::strategy::Strategy;

use crate::csv::parse_rules_csv;
use crate::init::{InitConfig, InitState};
use crate::machine::{Machine, Tape};
use crate::tape_init::{
    TapeInit, TapeLayout, HEAD_SYMBOL, LEFT_REPEAT_REGION, RIGHT_REPEAT_REGION,
};
use crate::types::{Direction, Sym};
use crate::HEAD_SYMBOL as RULE_CELL_SEP;

/// Max length of generated finite tape segments and repeat patterns.
pub const MAX_SEGMENT_LEN: usize = 8;
pub const MAX_REPEAT_LEN: usize = 4;

/// Any valid non-control tape symbol.
pub fn arb_sym() -> impl Strategy<Value = Sym> {
    any::<char>().prop_filter_map("valid Sym", |c| Sym::new(c).ok())
}

/// Symbol safe for rules CSV rows and `write|D|next` cells (no `|`, comma, or quotes).
pub fn arb_csv_sym() -> impl Strategy<Value = Sym> {
    arb_sym().prop_filter_map("CSV-safe symbol", |s| {
        let c = s.as_char();
        let invalid = [RULE_CELL_SEP, ',', '"', '\n', '\r', ' ', '\t'];

        if invalid.contains(&c) || c.is_whitespace() {
            None
        } else {
            Some(s)
        }
    })
}

fn sym_char_no_markers() -> impl Strategy<Value = char> {
    arb_sym().prop_filter_map("symbol is not a head marker", |s| {
        let c = s.as_char();
        if c == HEAD_SYMBOL || c == LEFT_REPEAT_REGION || c == RIGHT_REPEAT_REGION {
            None
        } else {
            Some(c)
        }
    })
}

/// String of tape symbols with no head-marker characters.
pub fn arb_segment_string() -> impl Strategy<Value = String> {
    prop::collection::vec(sym_char_no_markers(), 0..=MAX_SEGMENT_LEN)
        .prop_map(|chars| chars.into_iter().collect())
}

fn segment_without_head_markers() -> impl Strategy<Value = String> {
    arb_segment_string()
}

/// Non-empty repeat pattern string (no `<`, `>`, or `|`).
pub fn arb_repeat_string() -> impl Strategy<Value = String> {
    prop::collection::vec(sym_char_no_markers(), 1..=MAX_REPEAT_LEN)
        .prop_map(|chars| chars.into_iter().collect())
}

pub fn arb_direction() -> impl Strategy<Value = Direction> {
    prop_oneof![Just(Direction::L), Just(Direction::R),]
}

/// State label valid for CSV rules and init (`validate_state_label`).
pub fn arb_state_label() -> impl Strategy<Value = String> {
    prop::string::string_regex("[a-zA-Z0-9_]+").unwrap()
}

pub fn arb_init_state() -> impl Strategy<Value = InitState> {
    prop_oneof![
        arb_state_label().prop_map(InitState::String),
        (1i64..=20).prop_map(InitState::Int),
    ]
}

prop_compose! {
    pub fn arb_plain_split_tape_string()(
        left in segment_without_head_markers(),
        right in segment_without_head_markers(),
    ) -> String {
        format!("{left}{HEAD_SYMBOL}{right}")
    }
}

prop_compose! {
    pub fn arb_bracket_tape_string()(
        left in segment_without_head_markers(),
        right in segment_without_head_markers(),
        repeat_left in proptest::option::of(arb_repeat_string()),
        repeat_right in proptest::option::of(arb_repeat_string()),
    ) -> String {
        let prefix = repeat_left.unwrap_or_default();
        let suffix = repeat_right.unwrap_or_default();
        format!(
            "{prefix}{LEFT_REPEAT_REGION}{left}{HEAD_SYMBOL}{right}{RIGHT_REPEAT_REGION}{suffix}"
        )
    }
}

/// Linear, plain split, or split with optional repeat patterns.
pub fn arb_tape_layout() -> impl Strategy<Value = TapeLayout> {
    prop_oneof![
        segment_without_head_markers().prop_map(TapeLayout::Linear),
        (
            segment_without_head_markers(),
            segment_without_head_markers(),
        )
            .prop_map(|(left, right)| TapeLayout::Repeat {
                left,
                right,
                repeat_left: None,
                repeat_right: None,
            }),
        (
            segment_without_head_markers(),
            segment_without_head_markers(),
            proptest::option::of(arb_repeat_string()),
            proptest::option::of(arb_repeat_string()),
        )
            .prop_map(
                |(left, right, repeat_left, repeat_right)| TapeLayout::Repeat {
                    left,
                    right,
                    repeat_left,
                    repeat_right,
                }
            ),
    ]
}

prop_compose! {
    pub fn arb_tape_init()(layout in arb_tape_layout()) -> TapeInit {
        TapeInit { layout }
    }
}

prop_compose! {
    pub fn arb_tape()(
        blank in arb_sym(),
        layout in arb_tape_layout(),
    ) -> Tape {
        Tape::from_layout(blank, &layout).expect("generated layout must apply")
    }
}

prop_compose! {
    pub fn arb_init_config()(
        state in arb_init_state(),
        tape in arb_tape_init(),
        blank in arb_sym(),
    ) -> InitConfig {
        InitConfig {
            state,
            tape,
            blank: blank.as_char().to_string(),
        }
    }
}

fn build_rules_csv(
    states: &[String],
    reads: &[Sym],
    cells: &[Option<(Sym, Direction, String)>],
) -> String {
    let mut out = String::from("read");
    for label in states {
        out.push(',');
        out.push_str(label);
    }

    out.push('\n');

    let mut i = 0;
    for read in reads {
        out.push(read.as_char());
        for _ in states {
            out.push(',');
            if let Some((write, dir, next)) = &cells[i] {
                let d = match dir {
                    Direction::L => "L",
                    Direction::R => "R",
                };

                out.push_str(&format!(
                    "{}{}{}{}{}",
                    write.as_char(),
                    RULE_CELL_SEP,
                    d,
                    RULE_CELL_SEP,
                    next
                ));
            }

            i += 1;
        }

        out.push('\n');
    }

    out
}

/// Random but always parseable rules CSV (sparse transitions).
pub fn arb_rules_csv() -> impl Strategy<Value = String> {
    (
        prop::collection::hash_set(arb_state_label(), 1..=4),
        prop::collection::hash_set(arb_csv_sym(), 1..=4),
    )
        .prop_flat_map(|(state_set, read_set)| {
            let states: Vec<String> = state_set.into_iter().collect();
            let reads: Vec<Sym> = read_set.into_iter().collect();
            let n = states.len() * reads.len();
            let states_for_cells = states.clone();
            (
                Just(states),
                Just(reads),
                prop::collection::vec(
                    (
                        any::<bool>(),
                        arb_csv_sym(),
                        arb_direction(),
                        0..states_for_cells.len(),
                    )
                        .prop_map(move |(present, write, dir, idx)| {
                            if present {
                                Some((write, dir, states_for_cells[idx].clone()))
                            } else {
                                None
                            }
                        }),
                    n,
                ),
            )
                .prop_map(|(states, reads, cells)| build_rules_csv(&states, &reads, &cells))
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    proptest! {
        #[test]
        fn tape_write_then_read_roundtrip(index in -30i32..30, sym in arb_sym(), blank in arb_sym()) {
            let mut tape = Tape::new(blank);
            tape.write(index, sym);

            prop_assert_eq!(tape.read(index), sym);
        }

        #[test]
        fn tape_from_layout_succeeds(blank in arb_sym(), layout in arb_tape_layout()) {
            prop_assert!(Tape::from_layout(blank, &layout).is_ok());
        }

        #[test]
        fn plain_split_string_parses(layout in arb_plain_split_tape_string()) {
            let json = serde_json::json!({ "state": "s", "tape": layout }).to_string();
            let cfg = crate::parse_init_str(&json, crate::InitFormat::Json).expect("json init");
            prop_assert!(
                matches!(&cfg.tape.layout, TapeLayout::Repeat { .. }),
                "expected repeat layout"
            );
        }

        #[test]
        fn bracket_string_parses(layout in arb_bracket_tape_string()) {
            let json = serde_json::json!({ "state": "s", "tape": layout }).to_string();
            crate::parse_init_str(&json, crate::InitFormat::Json).expect("bracket tape json");
        }

        #[test]
        fn render_from_len_matches_span(start in -5i32..5, len in 0usize..12) {
            let blank = Sym::new('_').unwrap();
            let tape = Tape::from_layout(blank, &TapeLayout::Linear("abc".into())).unwrap();
            let end = start.saturating_add(len as i32);

            if end < start {
                return Ok(());
            }

            let rendered = tape.render_from(start, end);
            prop_assert_eq!(rendered.chars().count(), (end - start + 1) as usize);
        }

        #[test]
        fn generated_rules_csv_parses(csv in arb_rules_csv()) {
            let table = parse_rules_csv(&csv).expect("generated CSV must parse");
            prop_assert!(!table.states.is_empty());
            prop_assert!(!table.alphabet.is_empty());
            prop_assert_eq!(
                table.alphabet.len(),
                table.alphabet.iter().collect::<std::collections::HashSet<_>>().len(),
                "alphabet symbols are unique"
            );
        }

        #[test]
        fn machine_runs_bounded_steps_without_panic(
            csv in arb_rules_csv(),
            blank in arb_sym(),
            max_steps in 1u64..=40,
        ) {
            let table = parse_rules_csv(&csv).expect("csv");
            let state_label = table
                .state_label(table.states[0])
                .expect("state label")
                .to_string();
            let init_json = serde_json::json!({
                "state": state_label,
                "tape": "",
                "blank": blank.as_char().to_string(),
            })
            .to_string();

            let config =
                crate::parse_init_str(&init_json, crate::InitFormat::Json).expect("init json");
            let mut machine =
                Machine::from_table_and_init(table, &config).expect("machine from generated inputs");
            let mut steps = 0u64;

            while steps < max_steps && !machine.is_halted() {
                machine.step();
                steps += 1;
            }

            prop_assert_eq!(machine.step_count, steps);
        }

        #[test]
        fn write_blank_then_read_is_blank(index in -20i32..20, sym in arb_sym(), blank in arb_sym()) {
            let mut tape = Tape::new(blank);
            tape.write(index, sym);
            tape.write(index, blank);

            prop_assert_eq!(tape.read(index), blank);
        }
    }
}
