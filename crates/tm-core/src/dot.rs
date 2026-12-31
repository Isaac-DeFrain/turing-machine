use std::io::Write;

use crate::error::{Result, TmError};
use crate::types::{Direction, StateId, Sym};
use crate::{csv::TransitionTable, DOT_BLANK_SYMBOL};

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
    format!("{} → {}; {}", read, write, dir)
}

/// Stable Graphviz element id segment for a read symbol (`_` for blank, same as rules CSV).
fn sym_id_token(sym: Sym) -> String {
    if sym.is_blank() {
        DOT_BLANK_SYMBOL.to_string()
    } else {
        sym.as_char().to_string()
    }
}

pub fn write_dot(
    table: &TransitionTable,
    initial_state: Option<StateId>,
    initial_head_read: Option<Sym>,
    w: impl Write,
) -> Result<()> {
    write_dot_internal(table, initial_state, initial_head_read, false, DotStyle, w)
}

/// Like [`write_dot`], but state nodes and transitions get stable `id` attributes for SVG highlighting.
pub fn write_dot_with_ids(
    table: &TransitionTable,
    initial_state: Option<StateId>,
    initial_head_read: Option<Sym>,
    w: impl Write,
) -> Result<()> {
    write_dot_internal(table, initial_state, initial_head_read, true, DotStyle, w)
}

pub fn write_dot_with_style(
    table: &TransitionTable,
    initial_state: Option<StateId>,
    initial_head_read: Option<Sym>,
    style: DotStyle,
    w: impl Write,
) -> Result<()> {
    write_dot_internal(table, initial_state, initial_head_read, false, style, w)
}

fn format_element_id_attr(graphviz_id: &str) -> String {
    format!(r#"id="{}""#, escape_dot_string(graphviz_id))
}

fn node_attr_list(base: Option<&str>, with_ids: bool, graphviz_id: &str) -> String {
    let id_attr = format_element_id_attr(graphviz_id);
    match base {
        None if !with_ids => String::new(),
        None => format!("[{}]", id_attr),
        Some(attrs) if !with_ids => attrs.to_string(),
        Some(attrs) => {
            let inner = attrs.trim_start_matches('[').trim_end_matches(']');
            format!("[{inner}, {id_attr}]")
        }
    }
}

fn write_dot_internal(
    table: &TransitionTable,
    initial_state: Option<StateId>,
    initial_head_read: Option<Sym>,
    with_ids: bool,
    style: DotStyle,
    mut w: impl Write,
) -> Result<()> {
    let err = |e: std::io::Error| TmError::Output(e);
    writeln!(w, "digraph tm {{").map_err(err)?;
    style.write_preamble(&mut w)?;

    match initial_head_read {
        Some(head_read) => {
            let base = format_start_node_attrs(head_read);
            let head_attrs = if with_ids {
                let inner = base.trim_start_matches('[').trim_end_matches(']');
                format!("[{inner}, {}]", format_element_id_attr("tm-head"))
            } else {
                base
            };

            writeln!(w, "  {{ rank=min;").map_err(err)?;
            writeln!(w, "    __head__ {};", head_attrs).map_err(err)?;
            writeln!(w, "  }}").map_err(err)?;
        }
        None => writeln!(w, "  __head__ [shape=point, width=0, label=\"\"];").map_err(err)?,
    }

    let mut state_ids: Vec<StateId> = table.states.clone();
    state_ids.sort_unstable();

    for id in state_ids {
        let label = table.state_label(id).unwrap_or("?");
        let graphviz_id = format!("tm-state:{label}");
        let base = if initial_state == Some(id) {
            Some(style.initial_node_attrs())
        } else {
            None
        };

        let attrs = node_attr_list(base, with_ids, &graphviz_id);
        if attrs.is_empty() {
            writeln!(w, "  {};", dot_node_id(label)).map_err(err)?;
        } else {
            writeln!(w, "  {} {};", dot_node_id(label), attrs).map_err(err)?;
        }
    }

    let mut edges: Vec<(StateId, Sym, StateId, String)> = Vec::new();
    for (from, read, transition) in table.transitions() {
        let label = escape_dot_string(&format_edge_label(read, transition.write, transition.dir));
        edges.push((from, read, transition.next, label));
    }

    edges.sort_by(|a, b| {
        a.0.cmp(&b.0)
            .then(a.1.as_char().cmp(&b.1.as_char()))
            .then(a.2.cmp(&b.2))
            .then(a.3.cmp(&b.3))
    });

    for (from, read, to, label) in edges {
        let from_label = table.state_label(from).unwrap_or("?");
        let to_label = table.state_label(to).unwrap_or("?");

        if with_ids {
            let edge_id = format!("tm-edge:{from_label}:{}", sym_id_token(read));
            let id_attr = format_element_id_attr(&edge_id);
            writeln!(
                w,
                "  {} -> {} [label=\"{label}\", {id_attr}];",
                dot_node_id(from_label),
                dot_node_id(to_label),
            )
            .map_err(err)?;
        } else {
            writeln!(
                w,
                "  {} -> {} [label=\"{label}\"];",
                dot_node_id(from_label),
                dot_node_id(to_label),
            )
            .map_err(err)?;
        }
    }

    writeln!(w, "}}").map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::csv::parse_rules_csv;
    use crate::types::Sym;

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
  __head__ [shape=point, width=0, label=""];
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
        write_dot(&table, Some(1), None, &mut buf).expect("dot");

        let got = normalize_dot(&String::from_utf8(buf).unwrap());
        let expected = normalize_dot(
            r##"
digraph tm {
  graph [rankdir=LR, bgcolor="#ffffff", fontname="Helvetica", fontsize=12, splines=true, nodesep=0.6, ranksep=0.8, pad=0.4, margin=0.2];
  node [shape=circle, style=filled, fillcolor="#f4f4f5", color="#a1a1aa", fontname="Helvetica", fontsize=11, margin=0.12, penwidth=1];
  edge [fontname="Helvetica", fontsize=10, color="#71717a", arrowsize=0.8, penwidth=1];
  __head__ [shape=point, width=0, label=""];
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

    #[test]
    fn dot_with_ids_assigns_stable_state_and_edge_ids() {
        let table = parse_rules_csv(EXAMPLE).expect("parse");
        let mut buf = Vec::new();
        let head = Sym::parse_one("0", "test").expect("sym");
        write_dot_with_ids(&table, None, Some(head), &mut buf).expect("dot");

        let got = String::from_utf8(buf).unwrap();
        assert!(got.contains(r#"id="tm-head""#));
        assert!(got.contains(r#"id="tm-state:1""#));
        assert!(got.contains(r#"id="tm-edge:1:0""#));
        assert!(got.contains(r#"id="tm-edge:1:1""#));
        assert!(got.contains(r#"id="tm-edge:2:0""#));
    }

    #[test]
    fn dot_with_ids_uses_dot_for_blank_read() {
        const RULES: &str = "head,flip,stop\n_,_|L|stop,\n";
        let table = parse_rules_csv(RULES).expect("parse");

        let mut buf = Vec::new();
        write_dot_with_ids(&table, None, None, &mut buf).expect("dot");

        let got = String::from_utf8(buf).unwrap();
        assert!(
            got.contains(format!("id=\"tm-edge:flip:{DOT_BLANK_SYMBOL}\"").as_str()),
            "blank read edge id must not embed NUL: {got}"
        );
        assert!(!got.contains('\0'));
    }

    #[test]
    fn dot_with_ids_distinguishes_parallel_edges_on_same_states() {
        const RULES: &str = "head,1\na,b|R|1\nc,d|R|1\n";
        let table = parse_rules_csv(RULES).expect("parse");

        let mut buf = Vec::new();
        write_dot_with_ids(&table, None, None, &mut buf).expect("dot");

        let got = String::from_utf8(buf).unwrap();
        assert!(got.contains(r#"id="tm-edge:1:a""#));
        assert!(got.contains(r#"id="tm-edge:1:c""#));
    }
}
