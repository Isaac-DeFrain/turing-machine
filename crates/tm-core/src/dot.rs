use std::io::Write;

use crate::error::{Result, TmError};
use crate::types::{Direction, StateId, Sym};
use crate::{csv::TransitionTable, DOT_BLANK_SYMBOL};

/// Stable Graphviz `id` on the head-read symbol node (keep in sync with `web/src/tm/diagramIds.ts`).
pub const DOT_HEAD_ID: &str = "tm-head";
/// Prefix for state node ids: `{DOT_STATE_ID_PREFIX}<label>`.
pub const DOT_STATE_ID_PREFIX: &str = "tm-state:";
/// Prefix for transition edge ids: `{DOT_EDGE_ID_PREFIX}<from>:<read>`.
pub const DOT_EDGE_ID_PREFIX: &str = "tm-edge:";

fn dot_state_id(state_label: &str) -> String {
    format!("{DOT_STATE_ID_PREFIX}{state_label}")
}

fn dot_edge_id(from_state_label: &str, read: Sym) -> String {
    format!(
        "{DOT_EDGE_ID_PREFIX}{from_state_label}:{}",
        sym_id_token(read)
    )
}

/// Graphviz graph / node / edge defaults for [`write_dot`].
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct DotStyle;

impl DotStyle {
    fn write_preamble(&self, w: &mut impl Write) -> Result<()> {
        let err = |e: std::io::Error| TmError::Output(e);
        writeln!(
            w,
            "  graph [rankdir=LR, bgcolor=\"#ffffff\", fontname=\"Helvetica\", fontsize=12, \
             splines=true, nodesep=0.6, ranksep=0.8, pad=0.1, margin=0.05];"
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
        "fillcolor=\"#dcfce7\", color=\"#16a34a\", penwidth=2"
    }
}

fn escape_dot_string(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"")
}

fn dot_node_id(label: &str) -> String {
    format!("\"{}\"", escape_dot_string(label))
}

fn head_read_label_text(sym: Sym) -> String {
    if sym.is_blank() {
        DOT_BLANK_SYMBOL.to_string()
    } else {
        sym.to_string()
    }
}

fn format_head_node_attrs(head_read: Sym) -> String {
    let label = escape_dot_string(&head_read_label_text(head_read));
    format!(
        "shape=box, label=\"{label}\", style=filled, fillcolor=\"#ffffff\", color=\"#27272a\", \
         fontname=\"Helvetica\", fontsize=11, fixedsize=true, width=0.35, height=0.35, penwidth=1.5"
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

/// Joins DOT node attribute fragments. Alignment and shape belong in those fragments (e.g.
/// [`format_head_node_attrs`]); this only concatenates.
fn node_attr_list(parts: &[&str]) -> String {
    let inner = parts
        .iter()
        .copied()
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join(", ");
    if inner.is_empty() {
        String::new()
    } else {
        format!("[{inner}]")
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
            let head_body = format_head_node_attrs(head_read);
            let id_attr = with_ids.then(|| format_element_id_attr(DOT_HEAD_ID));
            let head_attrs =
                node_attr_list(&[head_body.as_str(), id_attr.as_deref().unwrap_or_default()]);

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
        let graphviz_id = dot_state_id(label);
        let id_attr = with_ids.then(|| format_element_id_attr(&graphviz_id));
        let initial_attrs = (initial_state == Some(id)).then(|| style.initial_node_attrs());
        let attrs = node_attr_list(&[
            initial_attrs.unwrap_or_default(),
            id_attr.as_deref().unwrap_or_default(),
        ]);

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
            let edge_id = dot_edge_id(from_label, read);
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
  graph [rankdir=LR, bgcolor="#ffffff", fontname="Helvetica", fontsize=12, splines=true, nodesep=0.6, ranksep=0.8, pad=0.1, margin=0.05];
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
  graph [rankdir=LR, bgcolor="#ffffff", fontname="Helvetica", fontsize=12, splines=true, nodesep=0.6, ranksep=0.8, pad=0.1, margin=0.05];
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
        assert!(got.contains(&format_element_id_attr(DOT_HEAD_ID)));
        assert!(got.contains(&format_element_id_attr(&dot_state_id("1"))));
        assert!(got.contains(&format_element_id_attr(&dot_edge_id(
            "1",
            Sym::parse_one("0", "test").unwrap()
        ))));
        assert!(got.contains(&format_element_id_attr(&dot_edge_id(
            "1",
            Sym::parse_one("1", "test").unwrap()
        ))));
        assert!(got.contains(&format_element_id_attr(&dot_edge_id(
            "2",
            Sym::parse_one("0", "test").unwrap()
        ))));
    }

    #[test]
    fn dot_with_ids_uses_dot_for_blank_read() {
        const RULES: &str = "head,flip,stop\n_,_|L|stop,\n";
        let table = parse_rules_csv(RULES).expect("parse");

        let mut buf = Vec::new();
        write_dot_with_ids(&table, None, None, &mut buf).expect("dot");

        let got = String::from_utf8(buf).unwrap();
        assert!(
            got.contains(&format_element_id_attr(&dot_edge_id("flip", Sym::blank()))),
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
        assert!(got.contains(&format_element_id_attr(&dot_edge_id(
            "1",
            Sym::parse_one("a", "test").unwrap()
        ))));
        assert!(got.contains(&format_element_id_attr(&dot_edge_id(
            "1",
            Sym::parse_one("c", "test").unwrap()
        ))));
    }
}
