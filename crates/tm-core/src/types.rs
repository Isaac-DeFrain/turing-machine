use std::fmt;

use serde::{Deserialize, Serialize};

pub type StateId = u32;

/// Tape symbol: single Unicode scalar.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Sym(char);

impl Sym {
    pub fn new(c: char) -> Result<Self, String> {
        if c.is_control() && c != '\t' {
            return Err(format!("invalid control symbol U+{:04X}", c as u32));
        }
        Ok(Self(c))
    }

    pub fn as_char(self) -> char {
        self.0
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

    pub fn delta(self) -> i32 {
        match self {
            Self::L => -1,
            Self::R => 1,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Transition {
    pub write: Sym,
    pub dir: Direction,
    pub next: StateId,
}
