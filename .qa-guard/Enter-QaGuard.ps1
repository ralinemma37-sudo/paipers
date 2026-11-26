# AF-04-B — garde opérateur QA-A pour la SESSION PowerShell courante uniquement (rien de persistant :
# ni PATH système, ni profil, ni configuration). À charger par : . .\.qa-guard\Enter-QaGuard.ps1
# - place .qa-guard\bin en tête du PATH de la session (supabase, eas, vercel → refus) ;
# - remplace npx, npm, pnpm et yarn dans la session par des fonctions qui refusent toute invocation d'un outil gardé
#   (y compris par chemin node_modules), et transmettent le reste à l'outil réel.
# Limite : un chemin absolu vers l'outil réel, un autre terminal ou un jeton global contournent ce garde.
$qaGuardRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$qaGuardBin = Join-Path $qaGuardRoot 'bin'
$qaGuardScript = Join-Path $qaGuardRoot 'qa-guard.mjs'
$env:PATH = $qaGuardBin + [System.IO.Path]::PathSeparator + $env:PATH

function Invoke-QaGuardedLauncher {
  param([string]$LauncherName, [object[]]$LauncherArgs)
  & node $qaGuardScript --check-args @LauncherArgs
  if ($LASTEXITCODE -ne 0) {
    Write-Error "[QA-A garde] REFUS : $LauncherName lance un outil gardé (supabase, eas, vercel). Rien n'est transmis."
    return
  }
  $real = Get-Command $LauncherName -CommandType Application -ErrorAction Stop | Select-Object -First 1
  & $real.Source @LauncherArgs
}
function npx { Invoke-QaGuardedLauncher -LauncherName 'npx' -LauncherArgs $args }
function npm { Invoke-QaGuardedLauncher -LauncherName 'npm' -LauncherArgs $args }
function pnpm { Invoke-QaGuardedLauncher -LauncherName 'pnpm' -LauncherArgs $args }
function yarn { Invoke-QaGuardedLauncher -LauncherName 'yarn' -LauncherArgs $args }
Write-Host "[QA-A garde] actif pour cette session : supabase, eas et vercel sont refusés."
