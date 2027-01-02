{
  description = "Deterministic single-tape Turing machine";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }: let
    systems = [
      "aarch64-darwin"
      "aarch64-linux"
      "x86_64-linux"
    ];

    forAllSystems = f:
      nixpkgs.lib.genAttrs systems (system: f (import nixpkgs { inherit system; }));
  in {
    packages = forAllSystems (pkgs: rec {
      default = tm-core;

      tm-core = pkgs.rustPlatform.buildRustPackage {
        pname = "tm-core";
        version = "0.1.0";
        src = pkgs.lib.fileset.toSource {
          root = ./.;
          fileset = pkgs.lib.fileset.unions [
            ./Cargo.lock
            ./Cargo.toml
            ./crates
            ./examples
          ];
        };

        cargoLock.lockFile = ./Cargo.lock;
        cargoBuildFlags = [ "-p" "tm-core" ];
        cargoTestFlags = [ "-p" "tm-core" ];

        meta = with pkgs.lib; {
          description = "Turing machine core: CSV rules, YAML/JSON init, step semantics";
          license = with licenses; [ mit asl20 ];
        };
      };
    });

    checks = self.packages;

    devShells = forAllSystems (pkgs: {
      default = pkgs.mkShell {
        packages = with pkgs; [
          rustc
          cargo
          cargo-watch
          cargo-machete
          clippy
          rustfmt
          statix
          deadnix
          graphviz
          just
          nodejs_26
          shellcheck
          shfmt
          lld
          wasm-pack
        ];
        RUST_SRC_PATH = "${pkgs.rustPlatform.rustLibSrc}";
      };
    });
  };
}
