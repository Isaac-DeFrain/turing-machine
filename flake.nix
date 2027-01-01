{
  description = "Deterministic single-tape Turing machine";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system: let
      pkgs = import nixpkgs { inherit system; };
      rustPlatform = pkgs.rustPlatform;

      tm-core = rustPlatform.buildRustPackage {
        pname = "tm-core";
        version = "0.1.0";
        src = ./.;

        cargoLock.lockFile = ./Cargo.lock;
        cargoBuildFlags = [ "-p" "tm-core" ];
        cargoTestFlags = [ "-p" "tm-core" ];

        meta = with pkgs.lib; {
          description = "Turing machine core: CSV rules, YAML/JSON init, step semantics";
          license = with licenses; [ mit asl20 ];
        };
      };

    in {
      packages = {
        default = tm-core;
        tm-core = tm-core;
      };

      checks = {
        default = tm-core;
        tm-core = tm-core;
      };

      devShells.default = pkgs.mkShell {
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
}