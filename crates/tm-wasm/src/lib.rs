//! Browser WASM bindings (`wasm-bindgen`) are planned for phase 3.

pub use tm_core;

/// Crate version string for packaging checks.
pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}
