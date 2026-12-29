use serde::Serialize;

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct SymbolStateTable {
    pub states: Vec<String>,
    pub rows: Vec<SymbolStateRow>,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct SymbolStateRow {
    pub read: char,
    pub cells: Vec<Option<String>>,
}
