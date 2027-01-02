{
  description = "Deterministic single-tape Turing machine";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;

      systems = [
        "aarch64-darwin"
        "aarch64-linux"
        "x86_64-linux"
      ];

      forAllSystems = f: lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});

      buildCrate =
        pkgs: pname: meta:
        pkgs.rustPlatform.buildRustPackage {
          inherit pname;
          inherit ((lib.importTOML ./Cargo.toml).workspace.package) version;

          src = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              ./Cargo.lock
              ./Cargo.toml
              ./crates
              ./examples
            ];
          };

          cargoLock.lockFile = ./Cargo.lock;
          cargoBuildFlags = [ "--package=${pname}" ];
          cargoTestFlags = [ "--package=${pname}" ];

          meta = {
            license = [
              lib.licenses.mit
              lib.licenses.asl20
            ];
          }
          // meta;
        };
    in
    {
      packages = forAllSystems (pkgs: rec {
        default = tm-cli;

        tm-cli = buildCrate pkgs "tm-cli" {
          description = "CLI for validating rules, emitting DOT, and running Turing machines";
          mainProgram = "tm";
        };
      });

      checks = forAllSystems (pkgs: {
        inherit (self.packages.${pkgs.stdenv.hostPlatform.system}) tm-cli;

        tm-core = buildCrate pkgs "tm-core" {
          description = "Turing machine core: CSV rules, YAML/JSON init, step semantics";
        };
      });

      formatter = forAllSystems (pkgs: pkgs.nixfmt-tree);

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.binaryen
            pkgs.cargo
            pkgs.cargo-machete
            pkgs.cargo-watch
            pkgs.clippy
            pkgs.deadnix
            pkgs.graphviz
            pkgs.just
            pkgs.lld
            pkgs.nodejs_26
            pkgs.rust-analyzer
            pkgs.rustc
            pkgs.rustfmt
            pkgs.shellcheck
            pkgs.shfmt
            pkgs.statix
            pkgs.wasm-pack
          ];
          RUST_SRC_PATH = pkgs.rustPlatform.rustLibSrc;
        };
      });
    };
}
