use std::io::Write;

use crate::csv::TransitionTable;
use crate::error::{Result, TmError};
use crate::types::{Direction, StateId, Sym};

/// Graphviz graph / node / edge defaults for [`write_dot`].
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct DotStyle;

impl DotStyle {
    fn write_preamble(&self, w: &mut impl Write) -> Result<()> {
        let err = |e: std::io::Error| TmError::Output(e);
        writeln!(
            w,
            "  graph [rankdir=LR, bgcolor=\"#ffffff\", fontname=\"Helvetica\", fontsize=12, \
             splines=true, nodesep=0.6, ranksep=0.8, pad=0.4, margin=0.2];"
        )
        .map_err(err)?;

        writeln!(
            w,
            "  node [shape=circle, style=filled, fillcolor=\"#f4f4f5\", color=\"#a1a1aa\", \
             fontname=\"Helvetica\", fontsize=11, margin=0.12, penwidth=1];"
        )
        .map_err(err)?;

        writeln!(
            w,
            "  edge [fontname=\"Helvetica\", fontsize=10, color=\"#71717a\", arrowsize=0.8, \
             penwidth=1];"
        )
        .map_err(err)?;

        Ok(())
    }

    fn initial_node_attrs(&self) -> &'static str {
        "[fillcolor=\"#dcfce7\", color=\"#16a34a\", penwidth=2]"
    }
}

fn escape_dot_string(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

fn dot_node_id(label: &str) -> String {
    format!("\"{}\"", escape_dot_string(label))
}

fn format_start_node_attrs(head_read: Sym) -> String {
    let label = escape_dot_string(&head_read.to_string());
    format!(
        "[shape=box, label=\"{label}\", style=filled, fillcolor=\"#ffffff\", color=\"#27272a\", \
         fontname=\"Helvetica\", fontsize=11, fixedsize=true, width=0.35, height=0.35, penwidth=1.5]"
    )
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
    initial_head_read: Option<Sym>,
    w: impl Write,
) -> Result<()> {
    write_dot_with_style(table, initial_state, initial_head_read, DotStyle, w)
}

pub fn write_dot_with_style(
    table: &TransitionTable,
    initial_state: Option<StateId>,
    initial_head_read: Option<Sym>,
    style: DotStyle,
    mut w: impl Write,
) -> Result<()> {
    let err = |e: std::io::Error| TmError::Output(e);
    writeln!(w, "digraph tm {{").map_err(err)?;
    style.write_preamble(&mut w)?;

    if let Some(initial) = initial_state {
        let label = table.state_label(initial).unwrap_or("?");
        match initial_head_read {
            Some(head_read) => {
                writeln!(w, "  __start__ {};", format_start_node_attrs(head_read)).map_err(err)?
            }
            None => writeln!(w, "  __start__ [shape=point, width=0, label=\"\"];").map_err(err)?,
        }

        writeln!(w, "  __start__ -> {};", dot_node_id(label)).map_err(err)?;
    }

    let mut state_ids: Vec<StateId> = table.states.clone();
    state_ids.sort_unstable();
    for id in state_ids {
        let label = table.state_label(id).unwrap_or("?");
        if initial_state == Some(id) {
            writeln!(
                w,
                "  {} {};",
                dot_node_id(label),
                style.initial_node_attrs()
            )
            .map_err(err)?;
        } else {
            writeln!(w, "  {};", dot_node_id(label)).map_err(err)?;
        }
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

    const THEME_LINES: &[&str] = &[
        "graph [rankdir=LR",
        "splines=true",
        "node [shape=circle, style=filled",
        "edge [fontname=\"Helvetica\"",
    ];

    fn normalize_dot(s: &str) -> String {
        s.lines()
            .map(str::trim)
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n")
    }

    #[test]
    fn dot_includes_theme_attrs() {
        let table = parse_rules_csv(EXAMPLE).expect("parse");
        let mut buf = Vec::new();
        write_dot(&table, None, None, &mut buf).expect("dot");
        let got = String::from_utf8(buf).unwrap();
        for needle in THEME_LINES {
            assert!(got.contains(needle), "expected DOT to contain {needle:?}");
        }
    }

    #[test]
    fn dot_snapshot_stable() {
        let table = parse_rules_csv(EXAMPLE).expect("parse");
        let mut buf = Vec::new();
        write_dot(&table, None, None, &mut buf).expect("dot");
        let got = normalize_dot(&String::from_utf8(buf).unwrap());

        let expected = normalize_dot(
            r##"
digraph tm {
  graph [rankdir=LR, bgcolor="#ffffff", fontname="Helvetica", fontsize=12, splines=true, nodesep=0.6, ranksep=0.8, pad=0.4, margin=0.2];
  node [shape=circle, style=filled, fillcolor="#f4f4f5", color="#a1a1aa", fontname="Helvetica", fontsize=11, margin=0.12, penwidth=1];
  edge [fontname="Helvetica", fontsize=10, color="#71717a", arrowsize=0.8, penwidth=1];
  "1";
  "2";
  "3";
  "1" -> "2" [label="0 → 1; R"];
  "1" -> "2" [label="1 → 1; L"];
  "2" -> "3" [label="0 → 0; R"];
  "2" -> "3" [label="1 → 0; L"];
}
"##,
        );
        assert_eq!(got, expected);
    }

    #[test]
    fn dot_marks_initial_state() {
        let table = parse_rules_csv(EXAMPLE).expect("parse");
        let mut buf = Vec::new();
        let head_read = Sym::parse_one("0", "test").expect("sym");
        write_dot(&table, Some(1), Some(head_read), &mut buf).expect("dot");

        let got = normalize_dot(&String::from_utf8(buf).unwrap());
        let expected = normalize_dot(
            r##"
digraph tm {
  graph [rankdir=LR, bgcolor="#ffffff", fontname="Helvetica", fontsize=12, splines=true, nodesep=0.6, ranksep=0.8, pad=0.4, margin=0.2];
  node [shape=circle, style=filled, fillcolor="#f4f4f5", color="#a1a1aa", fontname="Helvetica", fontsize=11, margin=0.12, penwidth=1];
  edge [fontname="Helvetica", fontsize=10, color="#71717a", arrowsize=0.8, penwidth=1];
  __start__ [shape=box, label="0", style=filled, fillcolor="#ffffff", color="#27272a", fontname="Helvetica", fontsize=11, fixedsize=true, width=0.35, height=0.35, penwidth=1.5];
  __start__ -> "1";
  "1" [fillcolor="#dcfce7", color="#16a34a", penwidth=2];
  "2";
  "3";
  "1" -> "2" [label="0 → 1; R"];
  "1" -> "2" [label="1 → 1; L"];
  "2" -> "3" [label="0 → 0; R"];
  "2" -> "3" [label="1 → 0; L"];
}
"##,
        );
        assert_eq!(got, expected);
    }
}
