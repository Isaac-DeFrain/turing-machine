//! Turing machine core: CSV rules, YAML/JSON init, `.tm` manifests, and step semantics.

mod csv;
mod dot;
mod error;
mod init;
mod machine;
mod state_map;
mod tape_init;
mod tm_file;
mod types;

pub const DOT_BLANK_SYMBOL: &str = "_";

#[cfg(test)]
pub mod proptest_gen;

pub use csv::{
    parse_rules_csv, SymbolStateRow, SymbolStateTable, TransitionTable, TRANSITION_CELL_SEPARATOR,
};
pub use dot::{
    write_dot, write_dot_with_ids, write_dot_with_style, DotStyle, DOT_EDGE_ID_PREFIX, DOT_HEAD_ID,
    DOT_STATE_ID_PREFIX,
};
pub use error::{Result, TmError};
pub use init::{
    detect_init_format_heuristic, load_from_paths, load_from_strings, parse_init_str, InitConfig,
    InitFormat, InitState,
};
pub use machine::{Machine, Snapshot, StepResult, Tape, TapeCell};
pub use state_map::StateMap;
pub use tape_init::{TapeInit, TapeLayout, HEAD_SYMBOL, LEFT_REPEAT_REGION, RIGHT_REPEAT_REGION};
pub use tm_file::{
    load_from_tm_path, load_from_tm_str, load_from_tm_str_with_files, parse_tm_str, TmFile,
    TmInitRef,
};
pub use types::{Direction, StateId, Sym, Transition, DEFAULT_BLANK_SYMBOL};
