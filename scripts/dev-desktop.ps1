$ErrorActionPreference = 'Stop'

# 若本地将 Rust 迁移至自定义目录，可在外部预先设置 RUSTUP_HOME / CARGO_HOME
if (-not $env:RUSTUP_HOME -and (Test-Path "D:\Rust\.rustup")) {
  $env:RUSTUP_HOME = "D:\Rust\.rustup"
}
if (-not $env:CARGO_HOME -and (Test-Path "D:\Rust\.cargo")) {
  $env:CARGO_HOME = "D:\Rust\.cargo"
}
if ($env:CARGO_HOME -and (Test-Path "$env:CARGO_HOME\bin")) {
  $env:PATH = "$env:CARGO_HOME\bin;$env:PATH"
}

Set-Location (Split-Path $PSScriptRoot -Parent)
npx tauri dev
