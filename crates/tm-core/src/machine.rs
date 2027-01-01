use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::csv::TransitionTable;
use crate::error::{Result, TmError};
use crate::init::InitConfig;
use crate::tape_init::TapeLayout;
use crate::types::{Direction, StateId, Sym};

#[derive(Clone, Debug)]
pub struct Tape {
    cells: HashMap<i32, Sym>,
    repeat_left: Option<Vec<Sym>>,
    repeat_right: Option<Vec<Sym>>,
    left_finite_start: i32,
    right_finite_end: i32,
}

impl Tape {
    pub fn new() -> Self {
        Self {
            cells: HashMap::new(),
            repeat_left: None,
            repeat_right: None,
            left_finite_start: 0,
            right_finite_end: 0,
        }
    }

    pub fn read(&self, index: i32) -> Sym {
        if let Some(sym) = self.cells.get(&index) {
            return *sym;
        }

        if index < 0 {
            if index < self.left_finite_start {
                if let Some(pat) = &self.repeat_left {
                    let offset = (self.left_finite_start - 1 - index) as usize;
                    return pat[offset % pat.len()];
                }
            }
        } else if index >= self.right_finite_end {
            if let Some(pat) = &self.repeat_right {
                let offset = (index - self.right_finite_end) as usize;
                return pat[offset % pat.len()];
            }
        }

        Sym::blank()
    }

    pub fn write(&mut self, index: i32, sym: Sym) {
        if sym.is_blank() {
            self.cells.remove(&index);
        } else {
            self.cells.insert(index, sym);
        }
    }

    pub fn render_from(&self, start: i32, end: i32) -> String {
        let mut out = String::new();
        for i in start..=end {
            out.push(self.read(i).as_char());
        }
        out
    }

    /// Construct a tape from a parsed init layout (used by tests and property generators).
    pub fn from_layout(layout: &TapeLayout) -> std::result::Result<Self, String> {
        let mut tape = Self::new();
        apply_tape_init(&mut tape, layout)?;
        Ok(tape)
    }
}

impl Default for Tape {
    fn default() -> Self {
        Self::new()
    }
}

fn parse_tape_chars(s: &str, context: &str) -> std::result::Result<Vec<Sym>, String> {
    s.chars()
        .map(|ch| Sym::new(ch).map_err(|e| format!("{context}: {e}")))
        .collect()
}

fn write_segment(tape: &mut Tape, start: i32, chars: &str) -> std::result::Result<(), String> {
    for (offset, ch) in chars.chars().enumerate() {
        let sym = Sym::new(ch).map_err(|e| format!("tape: {e}"))?;
        if !sym.is_blank() {
            tape.write(start + offset as i32, sym);
        }
    }
    Ok(())
}

fn apply_tape_init(tape: &mut Tape, layout: &TapeLayout) -> std::result::Result<(), String> {
    match layout {
        TapeLayout::Linear(s) => {
            tape.left_finite_start = 0;
            tape.right_finite_end = s.chars().count() as i32;
            write_segment(tape, 0, s)?;
        }
        TapeLayout::Repeat {
            left,
            right,
            repeat_left,
            repeat_right,
        } => {
            let left_len = left.chars().count() as i32;
            let right_len = right.chars().count() as i32;

            tape.left_finite_start = if left_len > 0 { -left_len } else { 0 };
            tape.right_finite_end = right_len;

            if !left.is_empty() {
                write_segment(tape, -left_len, left)?;
            }
            if !right.is_empty() {
                write_segment(tape, 0, right)?;
            }

            tape.repeat_left = repeat_left
                .as_ref()
                .map(|s| parse_tape_chars(s, "tape left-repeat"))
                .transpose()?;
            tape.repeat_right = repeat_right
                .as_ref()
                .map(|s| parse_tape_chars(s, "tape right-repeat"))
                .transpose()?;
        }
    }

    Ok(())
}

#[derive(Clone, Debug)]
pub struct Machine {
    pub table: TransitionTable,
    pub tape: Tape,
    pub head: i32,
    pub state: StateId,
    pub initial_state: StateId,
    pub step_count: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum StepResult {
    Applied {
        head: char,
        write: char,
        direction: Direction,
        prev_state: StateId,
        next_state: StateId,
        head_before: i32,
        head_after: i32,
    },
    Halted {
        state: StateId,
        head: i32,
        symbol: char,
    },
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct Snapshot {
    pub state: String,
    pub head: i32,
    pub step_count: u64,
    pub tape: Vec<TapeCell>,
    pub halted: bool,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct TapeCell {
    pub index: i32,
    pub symbol: char,
}

impl Machine {
    pub fn from_table_and_init(table: TransitionTable, config: &InitConfig) -> Result<Self> {
        let label = config.state.label();
        let state = table.state_id(&label).ok_or_else(|| {
            TmError::Init(format!(
                "initial state {:?} is not defined in the rules table",
                config.state
            ))
        })?;

        for ch in config.tape.collect_symbol_chars() {
            let sym = Sym::new(ch).map_err(TmError::Init)?;
            if !table.alphabet_blank_contains(sym) {
                return Err(TmError::Init(format!(
                    "tape symbol {ch:?} is not in the rules alphabet"
                )));
            }
        }

        let mut tape = Tape::new();
        apply_tape_init(&mut tape, &config.tape.layout).map_err(TmError::Init)?;

        Ok(Self {
            table,
            tape,
            head: 0,
            state,
            initial_state: state,
            step_count: 0,
        })
    }

    pub fn step(&mut self) -> StepResult {
        let head_sym = self.tape.read(self.head);
        let Some(transition) = self.table.transition(self.state, head_sym).cloned() else {
            return StepResult::Halted {
                state: self.state,
                head: self.head,
                symbol: head_sym.as_char(),
            };
        };

        let head_before = self.head;
        let prev_state = self.state;

        self.tape.write(self.head, transition.write);
        self.head += transition.dir.delta();
        self.state = transition.next;
        self.step_count += 1;

        StepResult::Applied {
            head: head_sym.as_char(),
            write: transition.write.as_char(),
            direction: transition.dir,
            prev_state,
            next_state: self.state,
            head_before,
            head_after: self.head,
        }
    }

    /// Reverses one applied step. The `step` value must be the JSON-deserialized result of
    /// the most recent [`Self::step`] call on this machine.
    pub fn undo(&mut self, step: &StepResult) -> Result<()> {
        let StepResult::Applied {
            head,
            prev_state,
            next_state,
            head_before,
            head_after,
            ..
        } = step
        else {
            return Err(TmError::Init("cannot undo a halted step".into()));
        };

        if self.step_count == 0 {
            return Err(TmError::Init("cannot undo: no steps applied".into()));
        }

        if self.head != *head_after {
            return Err(TmError::Init(format!(
                "cannot undo: head mismatch (expected {head_after}, got {})",
                self.head
            )));
        }

        if self.state != *next_state {
            return Err(TmError::Init(format!(
                "cannot undo: state mismatch (expected state id {next_state}, got {})",
                self.state
            )));
        }

        let read_sym = Sym::from_stored_char(*head).map_err(TmError::Init)?;
        self.tape.write(*head_before, read_sym);
        self.head = *head_before;
        self.state = *prev_state;
        self.step_count -= 1;
        Ok(())
    }

    pub fn is_halted(&self) -> bool {
        self.table
            .transition(self.state, self.tape.read(self.head))
            .is_none()
    }

    pub fn snapshot(&self) -> Snapshot {
        let mut indices: Vec<i32> = self.tape.cells.keys().copied().collect();
        indices.sort_unstable();
        let tape = indices
            .into_iter()
            .map(|index| TapeCell {
                index,
                symbol: self.tape.read(index).as_char(),
            })
            .collect();

        Snapshot {
            state: self
                .table
                .state_label(self.state)
                .unwrap_or("?")
                .to_string(),
            head: self.head,
            step_count: self.step_count,
            tape,
            halted: self.is_halted(),
        }
    }

    pub fn tape_string(&self, left: i32, right: i32) -> String {
        self.tape.render_from(left, right)
    }

    pub fn write_dot(&self, w: impl std::io::Write) -> Result<()> {
        let head = self.tape.read(self.head);
        crate::dot::write_dot(&self.table, Some(self.initial_state), Some(head), w)
    }

    pub fn write_dot_with_ids(&self, w: impl std::io::Write) -> Result<()> {
        let head = self.tape.read(self.head);
        crate::dot::write_dot_with_ids(&self.table, Some(self.initial_state), Some(head), w)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::csv::parse_rules_csv;
    use crate::init::{parse_init_str, InitFormat};

    const RULES: &str = "read,1\na,a|R|1\nb,b|R|1\nc,c|R|1\nd,d|R|1\n";

    fn machine_from_tape_yaml(tape_yaml: &str) -> Machine {
        let init = format!("state: \"1\"\n{tape_yaml}\n");
        let config = parse_init_str(&init, InitFormat::Yaml).unwrap();
        let table = parse_rules_csv(RULES).unwrap();
        Machine::from_table_and_init(table, &config).unwrap()
    }

    #[test]
    fn split_tape_head_at_zero() {
        let m = machine_from_tape_yaml("tape:\n  left: aacb\n  right: ad\n");
        assert_eq!(m.head, 0);
        assert_eq!(m.tape_string(-4, 1), "aacbad");
    }

    #[test]
    fn repeat_tape_reads_beyond_finite() {
        let config = parse_init_str(
            r#"state: "1"
tape:
  right:
    segment: a
    repeat: ab
"#,
            InitFormat::Yaml,
        )
        .unwrap();
        let table = parse_rules_csv(RULES).unwrap();
        let m = Machine::from_table_and_init(table, &config).unwrap();

        assert_eq!(m.tape.read(0).as_char(), 'a');
        assert_eq!(m.tape.read(1).as_char(), 'a');
        assert_eq!(m.tape.read(2).as_char(), 'b');
        assert_eq!(m.tape.read(3).as_char(), 'a');
    }

    #[test]
    fn undo_restores_blank_read_symbol() {
        const BLANK_READ_RULES: &str = "read,1\n_,x|R|1\n";
        let config = parse_init_str("state: \"1\"\ntape: \"\"\n", InitFormat::Yaml).unwrap();
        let table = parse_rules_csv(BLANK_READ_RULES).unwrap();
        let mut machine = Machine::from_table_and_init(table, &config).unwrap();
        let before = machine.snapshot();

        let step = machine.step();
        assert!(matches!(step, StepResult::Applied { .. }));
        assert_ne!(machine.snapshot(), before);

        machine.undo(&step).expect("undo blank read");
        assert_eq!(machine.snapshot(), before);
    }
}
