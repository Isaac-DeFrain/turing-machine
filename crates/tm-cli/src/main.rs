use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

use clap::{Args, Parser, Subcommand};
use tm_core::{load_from_paths, load_from_tm_path, Machine, StepResult, TmError};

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

#[derive(Args)]
struct RulesInitArgs {
    /// Machine manifest `.tm` (YAML with `rules` + `init` path or inline init).
    #[arg(
        short = 'f',
        long = "tm",
        value_name = "MACHINE.tm",
        conflicts_with_all = ["dir", "rules", "init"]
    )]
    tm: Option<PathBuf>,
    /// Machine directory: `rules.csv` and `init.yaml` / `init.yml` / `init.json`.
    #[arg(
        short = 'd',
        long,
        value_name = "DIR",
        conflicts_with_all = ["rules", "init", "tm"]
    )]
    dir: Option<PathBuf>,
    #[arg(
        short = 'r',
        long,
        value_name = "RULES.csv",
        requires = "init",
        conflicts_with_all = ["dir", "tm"]
    )]
    rules: Option<PathBuf>,
    #[arg(
        short = 'i',
        long,
        value_name = "INIT",
        requires = "rules",
        conflicts_with_all = ["dir", "tm"]
    )]
    init: Option<PathBuf>,
}

impl RulesInitArgs {
    fn load_machine(&self) -> tm_core::Result<Machine> {
        if let Some(tm) = &self.tm {
            return load_from_tm_path(tm);
        }

        let (rules, init) = self.resolve_paths()?;
        load_from_paths(&rules, &init)
    }

    fn resolve_paths(&self) -> tm_core::Result<(PathBuf, PathBuf)> {
        match (&self.dir, &self.rules, &self.init, &self.tm) {
            (Some(dir), None, None, None) => paths_from_dir(dir),
            (None, Some(rules), Some(init), None) => Ok((rules.clone(), init.clone())),
            (None, None, None, None) => Err(cli_usage(
                "provide -f <MACHINE.tm>, -d <DIR>, or both -r <RULES.csv> and -i <INIT>",
            )),
            (None, None, None, Some(_)) => unreachable!("tm handled in load_machine"),
            _ => Err(cli_usage(
                "use -f <MACHINE.tm>, -d <DIR> alone, or both -r <RULES.csv> and -i <INIT>",
            )),
        }
    }
}

#[derive(Subcommand)]
enum Commands {
    /// Parse rules and init; exit 0 if valid.
    Validate {
        #[command(flatten)]
        inputs: RulesInitArgs,
    },
    /// Write Graphviz DOT for the transition table.
    Dot {
        #[command(flatten)]
        inputs: RulesInitArgs,
        /// Output directory; writes `{name}.dot` (and `{name}.svg` with `--svg`) where `name` is the last path segment.
        #[arg(short = 'o', long, value_name = "DIR")]
        output: Option<PathBuf>,
        /// Also run `dot -Tsvg` on the written `.dot` file inside `-o`.
        #[arg(long)]
        svg: bool,
    },
    /// Run until halt or --max-steps.
    Run {
        #[command(flatten)]
        inputs: RulesInitArgs,
        #[arg(long)]
        max_steps: Option<u64>,
        #[arg(long)]
        trace: bool,
    },
}

fn main() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("warn"))
        .format_timestamp(None)
        .init();

    if let Err(e) = run() {
        eprintln!("{e}");
        std::process::exit(1);
    }
}

fn run() -> tm_core::Result<()> {
    match Cli::parse().command {
        Commands::Validate { inputs } => {
            inputs.load_machine()?;
            Ok(())
        }
        Commands::Dot {
            inputs,
            output,
            svg,
        } => {
            let machine = inputs.load_machine()?;
            run_dot(&machine, output.as_deref(), svg)
        }
        Commands::Run {
            inputs,
            max_steps,
            trace,
        } => {
            let mut machine = inputs.load_machine()?;

            run_machine(&mut machine, max_steps, trace)?;
            Ok(())
        }
    }
}

fn paths_from_dir(dir: &Path) -> tm_core::Result<(PathBuf, PathBuf)> {
    let rules = dir.join("rules.csv");
    if !rules.is_file() {
        return Err(missing_in_dir(dir, &rules, "rules.csv"));
    }

    let init = find_init_in_dir(dir)?;
    Ok((rules, init))
}

fn find_init_in_dir(dir: &Path) -> tm_core::Result<PathBuf> {
    for name in ["init.yaml", "init.yml", "init.json"] {
        let path = dir.join(name);
        if path.is_file() {
            return Ok(path);
        }
    }

    Err(TmError::Init(format!(
        "no init file in {} (expected init.yaml, init.yml, or init.json)",
        dir.display()
    )))
}

fn missing_in_dir(dir: &Path, path: &Path, expected: &str) -> TmError {
    TmError::Io {
        path: path.to_path_buf(),
        source: io::Error::new(
            io::ErrorKind::NotFound,
            format!(
                "expected {expected} in {} (got {})",
                dir.display(),
                path.display()
            ),
        ),
    }
}

fn cli_usage(message: &str) -> TmError {
    TmError::Output(io::Error::new(io::ErrorKind::InvalidInput, message))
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
