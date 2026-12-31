use std::collections::{HashMap, HashSet};

use super::symbol_state_table::{SymbolStateRow, SymbolStateTable};
use crate::error::{Result, TmError};
use crate::state_map::StateMap;
use crate::types::{Direction, StateId, Sym, Transition};

/// Separates `write`, direction, and `nextState` in a rules CSV cell.
pub const TRANSITION_CELL_SEPARATOR: char = '|';

#[derive(Clone, Debug)]
pub struct TransitionTable {
    pub state_map: StateMap,
    pub states: Vec<StateId>,
    pub alphabet: Vec<Sym>,
    transitions: HashMap<(StateId, Sym), Transition>,
}

impl TransitionTable {
    pub fn transition(&self, state: StateId, read: Sym) -> Option<&Transition> {
        self.transitions.get(&(state, read))
    }

    pub fn state_label(&self, id: StateId) -> Option<&str> {
        self.state_map.label(id)
    }

    pub fn state_id(&self, label: &str) -> Option<StateId> {
        self.state_map.id(label)
    }

    pub fn alphabet_contains(&self, sym: Sym) -> bool {
        self.alphabet.contains(&sym)
    }

    pub fn alphabet_blank_contains(&self, sym: Sym) -> bool {
        self.alphabet.contains(&sym) || sym == Sym::blank()
    }

    pub fn transitions(&self) -> impl Iterator<Item = (StateId, Sym, &Transition)> + Clone + '_ {
        self.transitions
            .iter()
            .map(|((state, read), t)| (*state, *read, t))
    }

    /// Transition table laid out like rules CSV: rows are read symbols, columns are states.
    /// TODO: add direction to cells.
    pub fn symbol_state_table(&self) -> SymbolStateTable {
        let states: Vec<String> = self
            .states
            .iter()
            .map(|id| self.state_label(*id).unwrap_or("?").to_string())
            .collect();

        let rows = self
            .alphabet
            .iter()
            .map(|read| {
                let cells = self
                    .states
                    .iter()
                    .map(|state_id| {
                        self.transition(*state_id, *read)
                            .map(|t| format_transition_cell(t, self))
                    })
                    .collect();
                SymbolStateRow {
                    read: read.as_char(),
                    cells,
                }
            })
            .collect();

        SymbolStateTable { states, rows }
    }
}

fn format_transition_cell(transition: &Transition, table: &TransitionTable) -> String {
    let next = table.state_label(transition.next).unwrap_or("?");
    format!(
        "{}{}{}{}{}",
        transition.write,
        TRANSITION_CELL_SEPARATOR,
        transition.dir,
        TRANSITION_CELL_SEPARATOR,
        next
    )
}

pub fn parse_rules_csv(csv_text: &str) -> Result<TransitionTable> {
    let csv_text = csv_text.trim_end();
    let mut reader = csv::ReaderBuilder::new()
        .trim(csv::Trim::All)
        .from_reader(csv_text.as_bytes());

    let headers = reader
        .headers()
        .map_err(|e| TmError::Csv(e.to_string()))?
        .clone();

    if headers.is_empty() {
        return Err(TmError::Csv("missing header row".into()));
    }

    let mut state_map = StateMap::default();
    let mut column_states: Vec<StateId> = Vec::new();
    let mut state_column_labels = HashSet::new();

    for hdr in headers.iter().skip(1) {
        if !state_column_labels.insert(hdr.to_string()) {
            return Err(TmError::Table(format!("duplicate state column {hdr:?}")));
        }

        let state = state_map.intern(hdr)?;
        column_states.push(state);
    }

    if column_states.is_empty() {
        return Err(TmError::Csv(
            "no state columns after read-symbol column".into(),
        ));
    }

    let mut transitions = HashMap::new();
    let mut alphabet = Vec::new();
    let mut alphabet_set = HashSet::new();

    for result in reader.records() {
        let record = result.map_err(|e| TmError::Csv(e.to_string()))?;
        if record.is_empty() {
            continue;
        }

        let read_sym = Sym::parse_for_table(record.get(0).unwrap_or(""), "read column")
            .map_err(TmError::Table)?;

        if !alphabet_set.insert(read_sym) {
            return Err(TmError::Table(format!(
                "duplicate read symbol row {}",
                read_sym
            )));
        }
        alphabet.push(read_sym);

        for (col_idx, state) in column_states.iter().enumerate() {
            let cell = record.get(col_idx + 1).unwrap_or("");
            if cell.is_empty() {
                continue;
            }

            let key = (*state, read_sym);
            if transitions.contains_key(&key) {
                let state_label = state_map.label(*state).unwrap_or("?");
                return Err(TmError::Table(format!(
                    "duplicate transition for (state {state_label}, read {read_sym})"
                )));
            }

            let transition = parse_cell(cell, *state, read_sym, &mut state_map)?;
            transitions.insert(key, transition);
        }
    }

    if alphabet.is_empty() {
        return Err(TmError::Csv("no data rows in rules CSV".into()));
    }

    let mut states: Vec<StateId> = state_map.ids().collect();
    states.sort_unstable();
    states.dedup();

    Ok(TransitionTable {
        state_map,
        states,
        alphabet,
        transitions,
    })
}

fn parse_cell(
    cell: &str,
    state: StateId,
    read: Sym,
    state_map: &mut StateMap,
) -> Result<Transition> {
    let parts: Vec<&str> = cell.split(TRANSITION_CELL_SEPARATOR).collect();
    if parts.len() != 3 {
        return Err(TmError::Table(format!(
            "cell for (read {read}, state {}): expected `write|L or R|nextState`, got {cell:?}",
            state_map.label(state).unwrap_or("?")
        )));
    }

    let write = Sym::parse_for_table(parts[0], "write symbol").map_err(TmError::Table)?;
    let dir = Direction::parse(parts[1]).map_err(TmError::Table)?;
    let next_label = parts[2].trim();
    let next = state_map.intern(next_label)?;
    Ok(Transition { write, dir, next })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::TmError;

    const EXAMPLE: &str = "head,1,2,3\n0,1|R|2,0|R|3,\n1,1|L|2,0|L|3,\n";

    #[test]
    fn parses_example_csv() {
        let table = parse_rules_csv(EXAMPLE).expect("parse");
        assert_eq!(table.states.len(), 3);
        assert_eq!(table.state_id("1"), Some(1));
        assert_eq!(table.state_id("3"), Some(3));
        assert_eq!(table.alphabet.len(), 2);
    }

    #[test]
    fn parses_named_states() {
        let csv = "sym,idle,mark,done\na,b|R|mark,b|L|done,\n";
        let table = parse_rules_csv(csv).expect("parse");
        let idle = table.state_id("idle").unwrap();
        let mark = table.state_id("mark").unwrap();

        assert!(table
            .transition(idle, Sym::parse_one("a", "a").unwrap())
            .is_some());
        let t = table
            .transition(idle, Sym::parse_one("a", "a").unwrap())
            .unwrap();
        assert_eq!(t.next, mark);
    }

    #[test]
    fn ignores_head_column_header_name() {
        let csv = "symbol,1,2\na,b|R|2,b|L|2\n";
        let table = parse_rules_csv(csv).expect("parse");

        assert_eq!(table.alphabet.len(), 1);
        assert!(table
            .transition(1, Sym::parse_one("a", "a").unwrap())
            .is_some());
    }

    #[test]
    fn rejects_malformed_cell() {
        let csv = "head,1\na,1|Z|2\n";
        let err = parse_rules_csv(csv).unwrap_err();
        assert!(matches!(err, TmError::Table(_)));
    }

    #[test]
    fn rejects_multi_char_read_symbol() {
        let csv = "head,1\nab,1|R|1\n";
        let err = parse_rules_csv(csv).unwrap_err();
        let TmError::Table(msg) = err else {
            panic!("expected table error");
        };
        assert!(msg.contains("expected one character"), "{msg}");
    }

    #[test]
    fn rejects_multi_char_write_symbol() {
        let csv = "head,1\na,ab|R|1\n";
        let err = parse_rules_csv(csv).unwrap_err();
        let TmError::Table(msg) = err else {
            panic!("expected table error");
        };
        assert!(msg.contains("expected one character"), "{msg}");
    }

    #[test]
    fn trims_trailing_newlines() {
        let csv = format!("{EXAMPLE}\n\n\n");
        let table = parse_rules_csv(&csv).expect("parse");
        assert_eq!(table.alphabet.len(), 2);
    }

    #[test]
    fn symbol_state_table_matches_binary_add_rules() {
        const RULES: &str = "head,a,b,c\n0,1|R|b,1|R|c,1|R|a\n1,0|L|b,0|L|c,0|R|a\n";
        let table = parse_rules_csv(RULES).expect("parse");
        let grid = table.symbol_state_table();

        assert_eq!(grid.states, ["a", "b", "c"]);
        assert_eq!(grid.rows.len(), 2);
        assert_eq!(grid.rows[0].read, '0');
        assert_eq!(
            grid.rows[0].cells,
            [
                Some("1|R|b".into()),
                Some("1|R|c".into()),
                Some("1|R|a".into())
            ]
        );
        assert_eq!(grid.rows[1].read, '1');
        assert_eq!(
            grid.rows[1].cells,
            [
                Some("0|L|b".into()),
                Some("0|L|c".into()),
                Some("0|R|a".into())
            ]
        );
    }
}
