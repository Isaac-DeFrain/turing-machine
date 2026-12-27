use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

use clap::{Parser, Subcommand};
use tm_core::{load_from_paths, Machine, StepResult};

#[derive(Parser)]
#[command(
    name = "tm",
    version,
    about = "Turing machine rules, DOT, and simulation"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Parse rules and init; exit 0 if valid.
    Validate {
        #[arg(short = 'r', long, value_name = "RULES.csv")]
        rules: PathBuf,
        #[arg(short = 'i', long, value_name = "INIT")]
        init: PathBuf,
    },
    /// Write Graphviz DOT for the transition table.
    Dot {
        #[arg(short = 'r', long, value_name = "RULES.csv")]
        rules: PathBuf,
        #[arg(short = 'i', long, value_name = "INIT")]
        init: PathBuf,
        /// Output directory; writes `{name}.dot` (and `{name}.svg` with `--svg`) where `name` is the last path segment.
        #[arg(short = 'o', long, value_name = "DIR")]
        output: Option<PathBuf>,
        /// Also run `dot -Tsvg` on the written `.dot` file inside `-o`.
        #[arg(long)]
        svg: bool,
    },
    /// Run until halt or --max-steps.
    Run {
        #[arg(short = 'r', long, value_name = "RULES.csv")]
        rules: PathBuf,
        #[arg(short = 'i', long, value_name = "INIT")]
        init: PathBuf,
        #[arg(long)]
        max_steps: Option<u64>,
        #[arg(long)]
        trace: bool,
    },
}

fn main() {
    if let Err(e) = run() {
        eprintln!("{e}");
        std::process::exit(1);
    }
}

fn run() -> tm_core::Result<()> {
    match Cli::parse().command {
        Commands::Validate { rules, init } => {
            load_from_paths(&rules, &init)?;
            Ok(())
        }
        Commands::Dot {
            rules,
            init,
            output,
            svg,
        } => {
            let machine = load_from_paths(&rules, &init)?;
            run_dot(&machine, output.as_deref(), svg)
        }
        Commands::Run {
            rules,
            init,
            max_steps,
            trace,
        } => {
            let mut machine = load_from_paths(&rules, &init)?;
            run_machine(&mut machine, max_steps, trace)?;
            Ok(())
        }
    }
}

fn run_dot(machine: &Machine, output: Option<&Path>, svg: bool) -> tm_core::Result<()> {
    let Some(dir) = output else {
        if svg {
            return Err(tm_core::TmError::Output(io::Error::new(
                io::ErrorKind::InvalidInput,
                "--svg requires -o <DIR>",
            )));
        }
        let mut stdout = io::stdout().lock();
        return machine.write_dot(&mut stdout);
    };

    fs::create_dir_all(dir).map_err(|source| tm_core::TmError::Io {
        path: dir.to_path_buf(),
        source,
    })?;

    let stem = dir
        .file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            tm_core::TmError::Output(io::Error::new(
                io::ErrorKind::InvalidInput,
                format!("output directory must have a name: {}", dir.display()),
            ))
        })?;

    let dot_path = dir.join(format!("{stem}.dot"));
    let mut file = File::create(&dot_path).map_err(|source| tm_core::TmError::Io {
        path: dot_path.clone(),
        source,
    })?;
    machine.write_dot(&mut file)?;

    if svg {
        let svg_path = dir.join(format!("{stem}.svg"));
        graphviz_dot_to_svg(&dot_path, &svg_path)?;
    }

    Ok(())
}

fn graphviz_dot_to_svg(dot_input: &Path, svg_output: &Path) -> tm_core::Result<()> {
    let status = Command::new("dot")
        .arg("-Tsvg")
        .arg(dot_input)
        .arg("-o")
        .arg(svg_output)
        .status()
        .map_err(tm_core::TmError::Output)?;
    graphviz_check_status(status)
}

fn graphviz_check_status(status: std::process::ExitStatus) -> tm_core::Result<()> {
    if status.success() {
        Ok(())
    } else {
        Err(tm_core::TmError::Output(io::Error::other(format!(
            "`dot` exited with {status}"
        ))))
    }
}

fn run_machine(machine: &mut Machine, max_steps: Option<u64>, trace: bool) -> tm_core::Result<()> {
    let cap = max_steps.unwrap_or(u64::MAX);
    while machine.step_count < cap {
        match machine.step() {
            StepResult::Applied {
                head,
                write,
                direction,
                next_state,
                head_after,
                ..
            } => {
                if trace {
                    let state = machine.table.state_label(next_state).unwrap_or("?");
                    eprintln!(
                        "step {}: read {head}, write {write}, {direction:?}, state {state}, head {head_after}",
                        machine.step_count
                    );
                }
            }
            StepResult::Halted {
                state,
                head,
                symbol,
            } => {
                if trace {
                    let label = machine.table.state_label(state).unwrap_or("?");
                    eprintln!("halted: state {label}, head {head}, symbol {symbol}");
                }
                break;
            }
        }
        if machine.is_halted() {
            break;
        }
    }
    Ok(())
}
