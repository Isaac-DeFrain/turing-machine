use std::fs::File;
use std::io;
use std::path::PathBuf;

use clap::{Parser, Subcommand};
use tm_core::{load_from_paths, write_dot, Machine, StepResult};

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
        #[arg(short = 'o', long, value_name = "FILE")]
        output: Option<PathBuf>,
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
        } => {
            let machine = load_from_paths(&rules, &init)?;
            match output {
                Some(path) => {
                    let mut file = File::create(&path)
                        .map_err(|source| tm_core::TmError::Io { path, source })?;
                    write_dot(&machine.table, &mut file)?;
                }
                None => {
                    let mut stdout = io::stdout().lock();
                    write_dot(&machine.table, &mut stdout)?;
                }
            }
            Ok(())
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
