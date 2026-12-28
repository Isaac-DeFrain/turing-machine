use serde::Deserialize;

/// In a tape string, marks the cell under the head (index `0`); not a tape symbol.
pub const HEAD_SYMBOL: char = '|';

/// Wraps the finite `left|right` segments; optional outer prefix/suffix are repeat patterns.
pub const LEFT_REPEAT_REGION: char = '<';
pub const RIGHT_REPEAT_REGION: char = '>';

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TapeInit {
    pub layout: TapeLayout,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TapeLayout {
    Linear(String),
    Repeat {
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
            TapeLayout::Repeat {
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

    fn from_str(s: &str) -> Result<Self, String> {
        let layout = if s.contains(LEFT_REPEAT_REGION) || s.contains(RIGHT_REPEAT_REGION) {
            parse_angle_bracket_form(s)?
        } else if s.contains(HEAD_SYMBOL) {
            parse_plain_head_split(s)?
        } else {
            TapeLayout::Linear(s.to_string())
        };

        Ok(Self { layout })
    }
}

fn parse_plain_head_split(s: &str) -> Result<TapeLayout, String> {
    let head_count = s.chars().filter(|&c| c == HEAD_SYMBOL).count();
    if head_count != 1 {
        return Err(format!(
            "tape string must contain exactly one head symbol '{}', found {head_count}",
            HEAD_SYMBOL
        ));
    }

    let (left, right) = s.split_once(HEAD_SYMBOL).expect("head symbol present");

    Ok(TapeLayout::Repeat {
        left: left.to_string(),
        right: right.to_string(),
        repeat_left: None,
        repeat_right: None,
    })
}

fn parse_angle_bracket_form(s: &str) -> Result<TapeLayout, String> {
    let open = s.find(LEFT_REPEAT_REGION).ok_or_else(|| {
        format!(
            "tape string: missing '{}' marking start of head region",
            LEFT_REPEAT_REGION
        )
    })?;
    let close = s.find(RIGHT_REPEAT_REGION).ok_or_else(|| {
        format!(
            "tape string: missing '{}' marking end of head region",
            RIGHT_REPEAT_REGION
        )
    })?;

    if open >= close {
        return Err(format!(
            "tape string: '{}' must precede '{}'",
            LEFT_REPEAT_REGION, RIGHT_REPEAT_REGION
        ));
    }
    if s[..open].contains(LEFT_REPEAT_REGION)
        || s[..open].contains(RIGHT_REPEAT_REGION)
        || s[close + 1..].contains(LEFT_REPEAT_REGION)
        || s[close + 1..].contains(RIGHT_REPEAT_REGION)
    {
        return Err(format!(
            "tape string: only one '{}...{}' head region is allowed",
            LEFT_REPEAT_REGION, RIGHT_REPEAT_REGION
        ));
    }

    let inner = &s[open + 1..close];
    let head_count = inner.chars().filter(|&c| c == HEAD_SYMBOL).count();
    if head_count != 1 {
        return Err(format!(
            "tape head region must contain exactly one '{}', found {head_count}",
            HEAD_SYMBOL
        ));
    }

    let (left, right) = inner
        .split_once(HEAD_SYMBOL)
        .expect("head symbol in inner region");
    let repeat_left = non_empty_opt(&s[..open]);
    let repeat_right = non_empty_opt(&s[close + 1..]);

    validate_repeat_pattern(repeat_left.as_deref(), "tape left repeat prefix")?;
    validate_repeat_pattern(repeat_right.as_deref(), "tape right repeat suffix")?;
    Ok(TapeLayout::Repeat {
        left: left.to_string(),
        right: right.to_string(),
        repeat_left,
        repeat_right,
    })
}

fn non_empty_opt(s: &str) -> Option<String> {
    if s.is_empty() {
        None
    } else {
        Some(s.to_string())
    }
}

fn validate_repeat_pattern(pat: Option<&str>, context: &str) -> Result<(), String> {
    if let Some(s) = pat {
        if s.is_empty() {
            return Err(format!("{context}: pattern must not be empty"));
        }
    }
    Ok(())
}

impl TapeInit {
    fn from_object(obj: TapeObject) -> Result<Self, String> {
        if !obj.left.has_content() && !obj.right.has_content() {
            return Err("tape object must include left/right and/or repeat patterns".to_string());
        }

        let (left, repeat_left) = resolve_side_input(&obj.left.input)?;
        let (right, repeat_right) = resolve_side_input(&obj.right.input)?;

        if let Some(s) = &repeat_left {
            if s.is_empty() {
                return Err("tape left.repeat: pattern must not be empty".to_string());
            }
        }
        if let Some(s) = &repeat_right {
            if s.is_empty() {
                return Err("tape right.repeat: pattern must not be empty".to_string());
            }
        }

        Ok(Self {
            layout: TapeLayout::Repeat {
                left,
                right,
                repeat_left,
                repeat_right,
            },
        })
    }
}

fn resolve_side_input(input: &Option<TapeSideInput>) -> Result<(String, Option<String>), String> {
    match input {
        None => Ok((String::new(), None)),
        Some(TapeSideInput::Finite(s)) => Ok((s.clone(), None)),
        Some(TapeSideInput::Object(obj)) => {
            Ok((obj.segment.clone().unwrap_or_default(), obj.repeat.clone()))
        }
    }
}

#[derive(Deserialize)]
#[serde(untagged)]
enum TapeSideInput {
    Finite(String),
    Object(TapeSideObject),
}

#[derive(Default, Deserialize)]
struct TapeSideObject {
    #[serde(default)]
    segment: Option<String>,
    #[serde(default)]
    repeat: Option<String>,
}

#[derive(Default)]
struct TapeSide {
    input: Option<TapeSideInput>,
}

impl TapeSide {
    fn has_content(&self) -> bool {
        self.input.is_some()
    }
}

#[derive(Default)]
pub(crate) struct TapeObject {
    left: TapeSide,
    right: TapeSide,
}

impl<'de> Deserialize<'de> for TapeObject {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        #[derive(Deserialize)]
        #[serde(deny_unknown_fields)]
        struct Raw {
            #[serde(default)]
            left: Option<TapeSideInput>,
            #[serde(default)]
            right: Option<TapeSideInput>,
        }

        let raw = Raw::deserialize(deserializer)?;
        Ok(Self {
            left: TapeSide { input: raw.left },
            right: TapeSide { input: raw.right },
        })
    }
}

pub(crate) mod serde_field {
    use serde::de::{self, Visitor};
    use serde::{Deserialize, Deserializer};

    use crate::HEAD_SYMBOL;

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
            let msg = format!(
                "a tape string (`{}` or `prefix<left{}right>suffix`), or a tape object",
                HEAD_SYMBOL, HEAD_SYMBOL
            );
            f.write_str(&msg)
        }

        fn visit_str<E>(self, v: &str) -> Result<Self::Value, E>
        where
            E: de::Error,
        {
            TapeInit::from_str(v).map_err(de::Error::custom)
        }

        fn visit_string<E>(self, v: String) -> Result<Self::Value, E>
        where
            E: de::Error,
        {
            TapeInit::from_str(&v).map_err(de::Error::custom)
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

    fn tape_init_err(tape: &str) -> String {
        let yaml = format!("state: \"1\"\ntape: {tape:?}\n");
        match parse_init_str(&yaml, InitFormat::Yaml) {
            Err(crate::error::TmError::Init(msg)) => msg,
            other => panic!("expected init error, got {other:?}"),
        }
    }

    #[test]
    fn head_symbol_is_single_unicode_scalar() {
        assert_eq!(HEAD_SYMBOL.len_utf8(), 1);
        assert!(!HEAD_SYMBOL.is_control());
    }

    #[test]
    fn rejects_multiple_head_symbols_in_plain_tape() {
        let msg = tape_init_err("a|b|c");
        assert!(msg.contains("exactly one head symbol"), "{msg}");
        assert!(msg.contains("found 2"), "{msg}");
    }

    #[test]
    fn rejects_missing_head_symbol_inside_bracket_region() {
        let msg = tape_init_err("xy<abc>01");
        assert!(msg.contains("exactly one"), "{msg}");
        assert!(msg.contains("found 0"), "{msg}");
    }

    #[test]
    fn rejects_multiple_head_symbols_inside_bracket_region() {
        let msg = tape_init_err("xy<a|b|c>01");
        assert!(msg.contains("exactly one"), "{msg}");
        assert!(msg.contains("found 2"), "{msg}");
    }

    #[test]
    fn head_symbol_splits_left_and_right() {
        let cfg = parse_init_str("state: \"a\"\ntape: \"10|11\"\n", InitFormat::Yaml).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Repeat {
                left: "10".into(),
                right: "11".into(),
                repeat_left: None,
                repeat_right: None,
            }
        );
    }

    #[test]
    fn pipe_string_split() {
        let cfg =
            parse_init_str("state: \"1\"\ntape: \"aacb|adccad\"\n", InitFormat::Yaml).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Repeat {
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
"#;
        let cfg = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Repeat {
                left: "aacb".into(),
                right: "adccad".into(),
                repeat_left: None,
                repeat_right: None,
            }
        );
    }

    #[test]
    fn object_nested_repeat() {
        let yaml = r#"
state: "1"
tape:
  left:
    repeat: aacb
  right:
    repeat: adccad
"#;
        let cfg = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Repeat {
                left: String::new(),
                right: String::new(),
                repeat_left: Some("aacb".into()),
                repeat_right: Some("adccad".into()),
            }
        );
    }

    /// README: `xy<abc|def>01` matches nested `left`/`right` segment + repeat objects.
    #[test]
    fn readme_tape_string_equivalent_to_nested() {
        use crate::csv::parse_rules_csv;
        use crate::machine::Machine;

        const RULES: &str = "read,1\na,a|R|1\nb,b|R|1\nc,c|R|1\nd,d|R|1\ne,e|R|1\nf,f|R|1\nx,x|R|1\ny,y|R|1\n0,0|R|1\n1,1|R|1\n";
        let bracket = r#"
state: "1"
tape: "xy<abc|def>01"
blank: "_"
"#;
        let object = r#"
state: "1"
tape:
  left:
    segment: abc
    repeat: xy
  right:
    segment: def
    repeat: "01"
blank: "_"
"#;

        let from_bracket = parse_init_str(bracket, InitFormat::Yaml).expect("bracket init");
        let from_object = parse_init_str(object, InitFormat::Yaml).expect("object init");

        assert_eq!(from_bracket.tape, from_object.tape);
        assert_eq!(
            from_bracket.tape.layout,
            TapeLayout::Repeat {
                left: "abc".into(),
                right: "def".into(),
                repeat_left: Some("xy".into()),
                repeat_right: Some("01".into()),
            }
        );

        let table = parse_rules_csv(RULES).expect("rules");
        let machine_bracket =
            Machine::from_table_and_init(table.clone(), &from_bracket).expect("bracket machine");
        let machine_object =
            Machine::from_table_and_init(table, &from_object).expect("object machine");
        assert_eq!(machine_bracket.snapshot(), machine_object.snapshot());
        assert_eq!(machine_bracket.head, 0);
        assert_eq!(machine_bracket.tape.read(0).as_char(), 'd');
        assert_eq!(machine_bracket.tape.read(-1).as_char(), 'c');
        assert_eq!(machine_bracket.tape.read(-4).as_char(), 'x');
        assert_eq!(machine_bracket.tape.read(-5).as_char(), 'y');
        assert_eq!(machine_bracket.tape.read(3).as_char(), '0');
    }

    #[test]
    fn object_nested_segment_and_repeat() {
        let yaml = r#"
state: "1"
tape:
  left:
    segment: aacb
    repeat: xy
  right: ad
"#;
        let cfg = parse_init_str(yaml, InitFormat::Yaml).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Repeat {
                left: "aacb".into(),
                right: "ad".into(),
                repeat_left: Some("xy".into()),
                repeat_right: None,
            }
        );
    }

    #[test]
    fn object_repeat_sides() {
        let json = r#"
{
  "state": 1,
  "tape": {
    "left": {
      "repeat": "aacb"
    },
    "right": {
      "repeat": "adccad"
    }
  },
  "blank": "-"
}"#;
        let cfg = parse_init_str(json, InitFormat::Json).unwrap();
        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Repeat {
                left: String::new(),
                right: String::new(),
                repeat_left: Some("aacb".into()),
                repeat_right: Some("adccad".into()),
            }
        );
    }

    #[test]
    fn head_symbol_only_marks_head_with_empty_sides() {
        let cfg = parse_init_str(
            "state: \"1\"\ntape: \"|\"\nblank: \"_\"\n",
            InitFormat::Yaml,
        )
        .unwrap();

        assert_eq!(
            cfg.tape.layout,
            TapeLayout::Repeat {
                left: String::new(),
                right: String::new(),
                repeat_left: None,
                repeat_right: None,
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
