param([ValidateSet('init','start','stop','health','backup','restore','cleanup','test','seed')][string]$Action='start',[string]$Directory='', [string]$Confirm='')
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
 if ($Action -eq 'init') { node scripts/init.mjs; if($LASTEXITCODE -ne 0){throw 'Init failed'}; docker compose build; if($LASTEXITCODE -ne 0){throw 'Build failed'} }
 elseif ($Action -eq 'seed') { docker compose exec -T backend npm run seed -w backend; if($LASTEXITCODE -ne 0){throw 'Seed failed'} }
 else { $arguments=@('scripts/ops.py',$Action); if($Directory){$arguments+=@('--directory',$Directory)}; if($Confirm){$arguments+=@('--confirm',$Confirm)}; python @arguments; if($LASTEXITCODE -ne 0){throw "$Action failed"} }
} finally { Pop-Location }
