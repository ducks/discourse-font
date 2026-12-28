{ pkgs ? import <nixpkgs> {} }:
pkgs.mkShell {
  packages = [ (pkgs.python3.withPackages (p: [ p.fonttools ])) pkgs.harfbuzz.dev ];
  FORUM_FONTS = "${pkgs.dejavu_fonts}/share/fonts/truetype";
}
