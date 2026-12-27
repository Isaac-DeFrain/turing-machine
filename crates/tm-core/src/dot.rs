use std::io::Write;

use crate::csv::TransitionTable;
use crate::error::{Result, TmError};
use crate::types::{Direction, StateId, Sym};

fn escape_dot_string(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

fn dot_node_id(label: &str) -> String {
    format!("\"{}\"", escape_dot_string(label))
}

fn format_edge_label(read: Sym, write: Sym, dir: Direction) -> String {
    let dir = match dir {
        Direction::L => "L",
        Direction::R => "R",
    };
    format!("{} → {}; {}", read, write, dir)
}

pub fn write_dot(
    table: &TransitionTable,
    initial_state: Option<StateId>,
    mut w: impl Write,
) -> Result<()> {
    let err = |e: std::io::Error| TmError::Output(e);

    writeln!(w, "digraph tm {{").map_err(err)?;
    writeln!(w, "  rankdir=LR;").map_err(err)?;

    if let Some(initial) = initial_state {
        let label = table.state_label(initial).unwrap_or("?");
        writeln!(w, "  __start__ [shape=point, width=0, label=\"\"];").map_err(err)?;
        writeln!(w, "  __start__ -> {};", dot_node_id(label)).map_err(err)?;
    }

    let mut state_ids: Vec<StateId> = table.states.clone();
    state_ids.sort_unstable();
    for id in state_ids {
        let label = table.state_label(id).unwrap_or("?");
        let attrs = if initial_state == Some(id) {
            "[shape=circle, penwidth=2]"
        } else {
            "[shape=circle]"
        };
        writeln!(w, "  {} {};", dot_node_id(label), attrs).map_err(err)?;
    }

    let mut edges: Vec<(StateId, StateId, String)> = Vec::new();
    for (from, read, transition) in table.transitions() {
        let label = escape_dot_string(&format_edge_label(read, transition.write, transition.dir));
        edges.push((from, transition.next, label));
    }

    edges.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));

    for (from, to, label) in edges {
        let from_label = table.state_label(from).unwrap_or("?");
        let to_label = table.state_label(to).unwrap_or("?");
        writeln!(
            w,
            "  {} -> {} [label=\"{}\"];",
            dot_node_id(from_label),
            dot_node_id(to_label),
            label
        )
        .map_err(err)?;
    }

    writeln!(w, "}}").map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::csv::parse_rules_csv;

    const EXAMPLE: &str = "head,1,2,3\n0,1|R|2,0|R|3,\n1,1|L|2,0|L|3,\n";

    fn normalize_dot(s: &str) -> String {
        s.lines()
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n")
    }

    #[test]
    fn dot_snapshot_stable() {
        let table = parse_rules_csv(EXAMPLE).expect("parse");
        let mut buf = Vec::new();
        write_dot(&table, None, &mut buf).expect("dot");
        let got = normalize_dot(&String::from_utf8(buf).unwrap());

        let expected = normalize_dot(
            r#"
digraph tm {
  rankdir=LR;
  "1" [shape=circle];
  "2" [shape=circle];
  "3" [shape=circle];
  "1" -> "2" [label="0 → 1; R"];
  "1" -> "2" [label="1 → 1; L"];
  "2" -> "3" [label="0 → 0; R"];
  "2" -> "3" [label="1 → 0; L"];
}
"#,
        );
        assert_eq!(got, expected);
    }

    #[test]
    fn dot_marks_initial_state() {
        let table = parse_rules_csv(EXAMPLE).expect("parse");
        let mut buf = Vec::new();
        write_dot(&table, Some(1), &mut buf).expect("dot");
        let got = normalize_dot(&String::from_utf8(buf).unwrap());

        let expected = normalize_dot(
            r#"
digraph tm {
  rankdir=LR;
  __start__ [shape=point, width=0, label=""];
  __start__ -> "1";
  "1" [shape=circle, penwidth=2];
  "2" [shape=circle];
  "3" [shape=circle];
  "1" -> "2" [label="0 → 1; R"];
  "1" -> "2" [label="1 → 1; L"];
  "2" -> "3" [label="0 → 0; R"];
  "2" -> "3" [label="1 → 0; L"];
}
"#,
        );
        assert_eq!(got, expected);
    }
}
