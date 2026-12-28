use std::collections::HashMap;

use crate::error::{Result, TmError};
use crate::types::StateId;

/// Bijection between stable internal ids and CSV/init state labels.
#[derive(Clone, Debug, Default)]
pub struct StateMap {
    id_to_label: Vec<String>,
    label_to_id: HashMap<String, StateId>,
}

pub fn validate_state_label(label: &str) -> Result<()> {
    let label = label.trim();
    if label.is_empty() {
        return Err(TmError::Table("state label must not be empty".into()));
    }
    if label.contains(',') {
        return Err(TmError::Table(format!(
            "state label {label:?} must not contain ','"
        )));
    }
    Ok(())
}

impl StateMap {
    pub fn intern(&mut self, label: &str) -> Result<StateId> {
        let label = label.trim();
        validate_state_label(label)?;
        if let Some(&id) = self.label_to_id.get(label) {
            return Ok(id);
        }
        let id = self
            .id_to_label
            .len()
            .checked_add(1)
            .expect("state id overflow") as StateId;
        self.label_to_id.insert(label.to_string(), id);
        self.id_to_label.push(label.to_string());
        Ok(id)
    }

    pub fn id(&self, label: &str) -> Option<StateId> {
        self.label_to_id.get(label.trim()).copied()
    }

    pub fn label(&self, id: StateId) -> Option<&str> {
        if id == 0 {
            return None;
        }
        self.id_to_label.get((id - 1) as usize).map(|s| s.as_str())
    }

    pub fn ids(&self) -> impl Iterator<Item = StateId> + '_ {
        1..=self.id_to_label.len() as StateId
    }

    pub fn len(&self) -> usize {
        self.id_to_label.len()
    }

    pub fn is_empty(&self) -> bool {
        self.id_to_label.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    use proptest::prelude::*;

    use crate::proptest_gen::arb_state_label;

    proptest! {
        #[test]
        fn validate_accepts_generated_labels(label in arb_state_label()) {
            validate_state_label(&label).expect("generated label");
        }

        #[test]
        fn intern_roundtrips(label in arb_state_label()) {
            let mut map = StateMap::default();
            let id = map.intern(&label).expect("intern");

            prop_assert_eq!(map.label(id), Some(label.as_str()));
            prop_assert_eq!(map.id(&label), Some(id));
            prop_assert_eq!(map.intern(&label).expect("re-intern"), id);
        }
    }

    #[test]
    fn round_trips_labels() {
        let mut map = StateMap::default();
        let a = map.intern("scan").unwrap();
        let b = map.intern("2").unwrap();

        assert_eq!(map.label(a), Some("scan"));
        assert_eq!(map.id("2"), Some(b));
        assert_eq!(map.intern("scan").unwrap(), a);
    }

    #[test]
    fn rejects_comma_in_label() {
        let mut map = StateMap::default();
        assert!(map.intern("a,b").is_err());
    }
}
