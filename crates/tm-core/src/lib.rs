//! Turing machine core: CSV transition rules, YAML/JSON init, and step semantics.

mod csv;
mod dot;
mod error;
mod init;
mod machine;
mod state_map;
mod tape_init;
mod types;

#[cfg(test)]
pub mod proptest_gen;

pub use csv::{parse_rules_csv, TransitionTable};
pub use dot::{write_dot, write_dot_with_style, DotStyle};
pub use error::{Result, TmError};
pub use init::{
    detect_init_format_heuristic, load_from_paths, load_from_strings, parse_init_str, InitConfig,
    InitFormat, InitState,
};
pub use machine::{Machine, Snapshot, StepResult, Tape, TapeCell};
pub use state_map::StateMap;
pub use tape_init::{TapeInit, TapeLayout, HEAD_SYMBOL};
pub use types::{Direction, StateId, Sym, Transition};
