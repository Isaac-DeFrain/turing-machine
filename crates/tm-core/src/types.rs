use std::fmt;

use serde::{Deserialize, Serialize};

use crate::DOT_BLANK_SYMBOL;

pub type StateId = u32;

/// Implicit tape cell symbol (U+0000). Not valid in init tape strings or arbitrary `Sym::new` input.
pub const DEFAULT_BLANK_SYMBOL: char = '\0';

/// Tape symbol: single Unicode scalar, or [`DEFAULT_BLANK_SYMBOL`] for empty cells.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Sym(char);

impl Sym {
    pub fn blank() -> Self {
        Self(DEFAULT_BLANK_SYMBOL)
    }

    pub fn is_blank(self) -> bool {
        self.0 == DEFAULT_BLANK_SYMBOL
    }

    pub fn new(c: char) -> Result<Self, String> {
        if c == DEFAULT_BLANK_SYMBOL || c.is_control() {
            return Err(format!("invalid control symbol U+{:04X}", c as u32));
        }
        Ok(Self(c))
    }

    pub fn as_char(self) -> char {
        self.0
    }

    /// Decode a symbol from step/snapshot wire format ([`DEFAULT_BLANK_SYMBOL`] is blank).
    pub fn from_stored_char(c: char) -> Result<Self, String> {
        if c == DEFAULT_BLANK_SYMBOL {
            return Ok(Self::blank());
        }
        Self::new(c)
    }

    /// Rules CSV read/write cells: `_` denotes the blank symbol.
    pub fn parse_for_table(s: &str, context: &str) -> Result<Self, String> {
        if s == DOT_BLANK_SYMBOL {
            return Ok(Self::blank());
        }
        Self::parse_one(s, context)
    }

    pub fn parse_one(s: &str, context: &str) -> Result<Self, String> {
        let mut chars = s.chars();
        let first = chars
            .next()
            .ok_or_else(|| format!("{context}: empty symbol"))?;

        if chars.next().is_some() {
            return Err(format!("{context}: expected one character, got {s:?}"));
        }

        Self::new(first)
    }
}

impl fmt::Display for Sym {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.is_blank() {
            return Ok(());
        }
        self.0.fmt(f)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Direction {
    L,
    R,
}

impl Direction {
    pub fn parse(s: &str) -> Result<Self, String> {
        match s.trim() {
            "L" => Ok(Self::L),
            "R" => Ok(Self::R),
            other => Err(format!("expected L or R, got {other:?}")),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::L => "L",
            Self::R => "R",
        }
    }

    pub fn delta(self) -> i32 {
        match self {
            Self::L => -1,
            Self::R => 1,
        }
    }
}

impl fmt::Display for Direction {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Transition {
    pub write: Sym,
    pub dir: Direction,
    pub next: StateId,
}

#[cfg(test)]
mod tests {
    use super::*;

    use proptest::prelude::*;

    use crate::proptest_gen::{arb_control_char, arb_direction, arb_sym};

    proptest! {
        #[test]
        fn direction_parse_roundtrips(dir in arb_direction()) {
            let s = match dir {
                Direction::L => "L",
                Direction::R => "R",
            };
            prop_assert_eq!(Direction::parse(s).expect("parse"), dir);
            prop_assert_eq!(dir.delta(), match dir {
                Direction::L => -1,
                Direction::R => 1,
            });
        }

        #[test]
        fn parse_one_roundtrips_valid_sym(sym in arb_sym()) {
            let s = sym.as_char().to_string();
            let parsed = Sym::parse_one(&s, "test").expect("single-scalar string");
            prop_assert_eq!(parsed, sym);
        }

        #[test]
        fn parse_one_rejects_two_scalar_string(a in arb_sym(), b in arb_sym()) {
            let s = format!("{}{}", a.as_char(), b.as_char());
            prop_assert!(Sym::parse_one(&s, "test").is_err());
        }

        #[test]
        fn new_rejects_generated_control_chars(c in arb_control_char()) {
            prop_assert!(Sym::new(c).is_err());
            prop_assert!(Sym::parse_one(&c.to_string(), "test").is_err());
        }
    }

    #[test]
    fn from_stored_char_roundtrips_blank() {
        let sym = Sym::from_stored_char(DEFAULT_BLANK_SYMBOL).expect("blank");
        assert!(sym.is_blank());
        assert_eq!(sym.as_char(), DEFAULT_BLANK_SYMBOL);
    }

    #[test]
    fn parse_one_rejects_empty() {
        let err = Sym::parse_one("", "blank").unwrap_err();
        assert!(err.contains("empty symbol"), "{err}");
    }

    #[test]
    fn parse_one_rejects_multiple_scalars() {
        let err = Sym::parse_one("ab", "read column").unwrap_err();
        assert!(err.contains("expected one character"), "{err}");

        let err = Sym::parse_one("10", "write symbol").unwrap_err();
        assert!(err.contains("expected one character"), "{err}");
    }
}
