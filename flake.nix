{
  description = "Development environment for d.universe-ts";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/master";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      nixpkgs,
      flake-utils,
      ...
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
        };
        nodejs = pkgs.nodejs_22;
        # Same pnpm as `packageManager` in package.json.
        # Bump both together. Hash: nix store prefetch-file --json https://registry.npmjs.org/pnpm/-/pnpm-<version>.tgz
        pnpm = pkgs.pnpm_10.override {
          version = "10.34.10";
          hash = "sha256-4eN5IR1SxVFXEhLBTsXe9d5mNMo4M+UiCIrg75t5a8k=";
          nodejs-slim = pkgs.nodejs-slim_22;
        };
      in
      {
        devShells.default = pkgs.mkShell {
          packages = [
            nodejs
            pnpm
          ];
          shellHook = ''
            echo "d.universe-ts dev shell loaded (node $(node --version), pnpm $(pnpm --version))"
          '';
        };
      }
    );
}
