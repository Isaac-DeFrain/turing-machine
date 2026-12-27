use serde::Deserialize;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TapeInit {
    pub layout: TapeLayout,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TapeLayout {
    /// Head at index `0`; symbols occupy `0..len`.
    Linear(String),
    /// Head at index `0`; finite `left` at negative indices; `right` from `0`.
    Split {
        left: String,
        right: String,
        repeat_left: Option<String>,
        repeat_right: Option<String>,
    },
}

impl TapeInit {
    pub fn collect_symbol_chars(&self) -> Vec<char> {
        let mut out = Vec::new();
        match &self.layout {
            TapeLayout::Linear(s) => out.extend(s.chars()),
            TapeLayout::Split {
                left,
                right,
                repeat_left,
                repeat_right,
            } => {
                out.extend(left.chars());
                out.extend(right.chars());

                if let Some(s) = repeat_left {
                    out.extend(s.chars());
                }

                if let Some(s) = repeat_right {
                    out.extend(s.chars());
                }
            }
        }
        out
    }

    fn from_str_form(s: &str) -> Result<Self, String> {
        if let Some((left, right)) = s.split_once('|') {
            Ok(Self {
                layout: TapeLayout::Split {
                    left: left.to_string(),
                    right: right.to_string(),
                    repeat_left: None,
                    repeat_right: None,
                },
            })
        } else {
            Ok(Self {
                layout: TapeLayout::Linear(s.to_string()),
            })
        }
    }

    fn from_object(obj: TapeObject) -> Result<Self, String> {
        let has_finite_left = obj.left.is_some();
        let has_finite_right = obj.right.is_some();
        let has_repeat_left = obj.left_repeat.is_some();
        let has_repeat_right = obj.right_repeat.is_some();

        if !has_finite_left && !has_finite_right && !has_repeat_left && !has_repeat_right {
            return Err(
                "tape object must include left/right and/or left-repeat/right-repeat".to_string(),
            );
        }

        let left = obj.left.unwrap_or_default();
        let right = obj.right.unwrap_or_default();
        let repeat_left = obj.left_repeat;
        let repeat_right = obj.right_repeat;

        if let Some(s) = &repeat_left {
            if s.is_empty() {
                return Err("tape left-repeat: pattern must not be empty".to_string());
            }
        }
        if let Some(s) = &repeat_right {
            if s.is_empty() {
                return Err("tape right-repeat: pattern must not be empty".to_string());
            }
        }

        Ok(Self {
            layout: TapeLayout::Split {
                left,
                right,
                repeat_left,
                repeat_right,
            },
        })
    }
}

#[derive(Default, Deserialize)]
pub(crate) struct TapeObject {
    #[serde(default)]
    left: Option<String>,
    #[serde(default)]
    right: Option<String>,
    #[serde(default, rename = "left-repeat")]
    left_repeat: Option<String>,
    #[serde(default, rename = "right-repeat")]
    right_repeat: Option<String>,
}

pub(crate) mod serde_field {
    use serde::de::{self, Visitor};
    use serde::{Deserialize, Deserializer};

    use super::{TapeInit, TapeObject};

    pub fn deserialize<'de, D>(deserializer: D) -> Result<TapeInit, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_any(TapeInitVisitor)
    }

    struct TapeInitVisitor;

    impl<'de> Visitor<'de> for TapeInitVisitor {
        type Value = TapeInit;

        fn expecting(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            f.write_str("a tape string, a `left|right` string, or a tape object")
        }

        fn visit_str<E>(self, v: &str) -> Result<Self::Value, E>
        where
            E: de::Error,
        {
            TapeInit::from_str_form(v).map_err(de::Error::custom)
        }

        fn visit_string<E>(self, v: String) -> Result<Self::Value, E>
        where
            E: de::Error,
        {
            TapeInit::from_str_form(&v).map_err(de::Error::custom)
        }

        fn visit_map<M>(self, map: M) -> Result<Self::Value, M::Error>
        where
            M: de::MapAccess<'de>,
        {
            let raw = TapeObject::deserialize(de::value::MapAccessDeserializer::new(map))?;
            TapeInit::from_object(raw).map_err(de::Error::custom)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::init::{parse_init_str, InitFormat};

    #[test]
    fn pipe_string_split() {
        let cfg = parse_init_str(
            "state: \"1\"\ntape: \"aacb|adccad\"\nblank: \"_\"\n",
            InitFormat::Yaml,
        )
        .unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Split {
                left: "aacb".into(),
                right: "adccad".into(),
                repeat_left: None,
                repeat_right: None,
            }
        );
    }

    #[test]
    fn object_left_right() {
        let yaml = r#"
state: "1"
tape:
  left: aacb
  right: adccad
blank: "_"
"#;
        let cfg = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Split {
                left: "aacb".into(),
                right: "adccad".into(),
                repeat_left: None,
                repeat_right: None,
            }
        );
    }

    #[test]
    fn object_repeat_sides() {
        let yaml = r#"
state: "1"
tape:
  left-repeat: aacb
  right-repeat: adccad
blank: "_"
"#;
        let cfg = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Split {
                left: String::new(),
                right: String::new(),
                repeat_left: Some("aacb".into()),
                repeat_right: Some("adccad".into()),
            }
        );
    }

    #[test]
    fn linear_unchanged() {
        let cfg = parse_init_str(
            "state: \"1\"\ntape: \"1011\"\nblank: \"_\"\n",
            InitFormat::Yaml,
        )
        .unwrap();
        assert_eq!(cfg.tape.layout, TapeLayout::Linear("1011".into()));
    }
}
