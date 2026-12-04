# Guild installer (native Windows, PowerShell 5.1 or 7)
#
#   irm https://guildstack.dev/install.ps1 | iex
#
# or, with options, from a downloaded copy:
#
#   powershell -ExecutionPolicy Bypass -File install.ps1 --hosts claude-code-cli,codex-cli --yes
#
# This script holds no install logic. It finds a runtime (Bun on PATH, else
# Node 22.13 or later) before anything is written, finds the Guild source (this
# checkout, or a shallow clone of the channel's branch), and runs the compiled
# installer core, installer\dist\guild-installer.js, with every argument passed
# through. The core's exit code is this script's exit code:
# 0 done, 1 usage/runtime/no host, 2 unknown host or scope, 3 consent,
# 4 refused surface, 5 some hosts failed.
#
# Environment: GUILD_SOURCE_REPO, GUILD_CHANNEL, GUILD_SOURCE_REF,
# GUILD_INSTALLER_RUNTIME (node | bun).

$ErrorActionPreference = 'Stop'
$GuildArgs = @($args)

function Fail([string]$Message) {
  [Console]::Error.WriteLine("guild-install: $Message")
  exit 1
}

function Test-NodeFloor {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return $false }
  & $node.Source -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>$null
  return ($LASTEXITCODE -eq 0)
}

# Runtime: Bun, else Node 22.13 or later. Checked before anything is written.
$Runtime = $null
switch ($env:GUILD_INSTALLER_RUNTIME) {
  'bun' {
    $b = Get-Command bun -ErrorAction SilentlyContinue
    if (-not $b) { Fail 'GUILD_INSTALLER_RUNTIME=bun but bun is not on PATH' }
    $Runtime = $b.Source
  }
  'node' {
    if (-not (Test-NodeFloor)) { Fail 'GUILD_INSTALLER_RUNTIME=node but Node 22.13 or later is not on PATH' }
    $Runtime = (Get-Command node).Source
  }
  default {
    $b = Get-Command bun -ErrorAction SilentlyContinue
    if ($b) { $Runtime = $b.Source }
    elseif (Test-NodeFloor) { $Runtime = (Get-Command node).Source }
    else { Fail 'Guild needs Bun, or Node 22.13 or later, on PATH. Install one (https://nodejs.org or https://bun.sh) and re-run. Nothing was written.' }
  }
}

# Source: this checkout, or a shallow clone of the channel's branch.
$ScriptDir = if ($PSCommandPath) { Split-Path -Parent $PSCommandPath } else { $null }
# The core reports on stderr; under 'Stop', Windows PowerShell 5.1 can turn a
# native command's stderr into a terminating error and lose its exit code.
if ($ScriptDir -and (Test-Path -LiteralPath (Join-Path $ScriptDir 'installer\dist\guild-installer.js'))) {
  $ErrorActionPreference = 'Continue'
  & $Runtime (Join-Path $ScriptDir 'installer\dist\guild-installer.js') @GuildArgs
  exit $LASTEXITCODE
}

$Channel = if ($env:GUILD_CHANNEL) { $env:GUILD_CHANNEL } else { 'stable' }
for ($i = 0; $i -lt $GuildArgs.Count; $i++) {
  $a = [string]$GuildArgs[$i]
  if ($a -like '--channel=*') { $Channel = $a.Substring(10) }
  elseif ($a -eq '--channel' -and $i + 1 -lt $GuildArgs.Count) { $Channel = [string]$GuildArgs[$i + 1] }
}
switch ($Channel) {
  'stable' { $Ref = if ($env:GUILD_SOURCE_REF) { $env:GUILD_SOURCE_REF } else { 'main' } }
  { $_ -in 'beta', 'next' } { $Ref = if ($env:GUILD_SOURCE_REF) { $env:GUILD_SOURCE_REF } else { 'next' } }
  default { Fail "unknown --channel: $Channel (expected stable|beta)" }
}

$git = Get-Command git -ErrorAction SilentlyContinue
if (-not $git) { Fail "git is needed to fetch Guild (channel $Channel). Nothing was written." }
$Repo = if ($env:GUILD_SOURCE_REPO) { $env:GUILD_SOURCE_REPO } else { 'https://github.com/lookatitude/guild.git' }
$Tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("guild-" + [System.Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
  Write-Output "[guild] fetching $Ref ($Channel) from $Repo"
  & $git.Source clone --quiet --depth 1 --branch $Ref $Repo (Join-Path $Tmp 'guild')
  if ($LASTEXITCODE -ne 0) { Fail "git clone of $Ref failed" }
  $Entry = Join-Path $Tmp 'guild\installer\dist\guild-installer.js'
  if (-not (Test-Path -LiteralPath $Entry)) {
    Fail "$Ref predates the Windows installer (no installer\dist\guild-installer.js). Use --channel beta, or install from WSL with install.sh."
  }
  $ErrorActionPreference = 'Continue'
  & $Runtime $Entry --source-clone --source-ref $Ref @GuildArgs
  $code = $LASTEXITCODE
} finally {
  Remove-Item -LiteralPath $Tmp -Recurse -Force -ErrorAction SilentlyContinue
}
exit $code
