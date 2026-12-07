# Runs only a new loopback MySQL instance. Requires MySQL 8 and the project's Node dependencies.
param([string]$MySqlBin = 'C:\Program Files\MySQL\MySQL Server 8.0\bin', [switch]$StatusLoad, [switch]$StatusQuotaProbe)
if ($StatusLoad -and $StatusQuotaProbe) { throw 'Select one status test per run.' }
$ErrorActionPreference = 'Stop'
$mysqld = (Get-Item -LiteralPath (Join-Path $MySqlBin 'mysqld.exe')).FullName
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$token = [guid]::NewGuid().ToString('N')
$directory = Join-Path $tempRoot "card-plan-commit-$token"
$data = Join-Path $directory 'data'
$manifest = Join-Path $directory 'expected-orders.json'
$database = "momevia_cardplan_qa_$token"
$password = [guid]::NewGuid().ToString('N')
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
$port = $listener.LocalEndpoint.Port
$listener.Stop()
$workerName = if ($StatusLoad -or $StatusQuotaProbe) { 'card-plan-status-load.mjs' } else { 'card-plan-commit-recovery.mjs' }
$worker = Join-Path $PSScriptRoot $workerName
$server = $null

function Start-QaServer([bool]$firstStart) {
    $arguments = @('--no-defaults', "--datadir=`"$data`"", "--port=$port", '--bind-address=127.0.0.1',
        '--mysqlx=OFF', '--no-monitor', '--innodb-flush-log-at-trx-commit=1', '--console')
    $log = Join-Path $directory "mysql-$firstStart.log"
    if ($firstStart) {
        $init = Join-Path $directory 'initialize.sql'
        [IO.File]::WriteAllText($init, "ALTER USER 'root'@'localhost' IDENTIFIED BY '$password';" + [Environment]::NewLine + "CREATE DATABASE $database;")
        $arguments += "--init-file=`"$init`""
    }
    $script:server = Start-Process -FilePath $mysqld -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardError $log
    for ($i = 0; $i -lt 200; $i++) {
        if ($server.HasExited) { throw 'The isolated MySQL instance exited before becoming ready.' }
        if (Select-String -LiteralPath $log -Pattern 'ready for connections' -Quiet) { return }
        Start-Sleep -Milliseconds 200
    }
    throw 'Timed out waiting for the isolated MySQL instance.'
}

function Stop-QaServer {
    if ($null -ne $server -and !$server.HasExited) {
        # This handle belongs to the disposable server created above. Keep its data directory for restart.
        $server.Kill()
        if (!$server.WaitForExit(10000)) { throw 'Isolated MySQL instance did not exit.' }
    }
}

function Run-Phase([string]$name, [int]$expected = 0) {
    $processInfo = [Diagnostics.ProcessStartInfo]::new()
    $processInfo.FileName = (Get-Command node -CommandType Application | Select-Object -First 1).Source
    $processInfo.Arguments = "`"$worker`" $name `"$manifest`""
    $processInfo.UseShellExecute = $false
    $processInfo.CreateNoWindow = $true
    $processInfo.EnvironmentVariables['CARD_PLAN_QA_DATABASE'] = $database
    $processInfo.EnvironmentVariables['CARD_PLAN_QA_USER'] = 'root'
    $processInfo.EnvironmentVariables['CARD_PLAN_QA_PASSWORD'] = $password
    $processInfo.EnvironmentVariables['CARD_PLAN_QA_PORT'] = [string]$port
    $processInfo.RedirectStandardOutput = $true
    $processInfo.RedirectStandardError = $true
    $child = [Diagnostics.Process]::Start($processInfo)
    $timeout = if ($StatusLoad) { 900000 } else { 100000 }
    $elapsed = [Diagnostics.Stopwatch]::StartNew()
    $errorText = $child.StandardError.ReadToEndAsync()
    try {
        do {
            $line = $child.StandardOutput.ReadLineAsync()
            $remaining = [Math]::Max(0, $timeout - [int]$elapsed.ElapsedMilliseconds)
            if (!$line.Wait($remaining)) { throw "Timed out in QA phase $name" }
            if ($null -ne $line.Result) { Write-Output $line.Result }
        } while ($null -ne $line.Result)
        $remaining = [Math]::Max(0, $timeout - [int]$elapsed.ElapsedMilliseconds)
        if (!$child.WaitForExit($remaining)) { throw "Timed out in QA phase $name" }
        if ($errorText.Result) { Write-Output $errorText.Result.TrimEnd() }
        if ($child.ExitCode -ne $expected) { throw "QA phase $name exited with code $($child.ExitCode), expected $expected." }
    } finally {
        if (!$child.HasExited) { $child.Kill(); $child.WaitForExit() }
        $child.Dispose()
    }
}

New-Item -ItemType Directory -Path $directory | Out-Null
try {
    & $mysqld --no-defaults --initialize-insecure "--datadir=$data"
    if ($LASTEXITCODE) { throw 'Could not initialize the isolated MySQL data directory.' }
    Start-QaServer $true
    if ($StatusLoad) { Run-Phase 'load'; return }
    if ($StatusQuotaProbe) { Run-Phase 'quota'; return }
    Run-Phase 'prepare'
    Run-Phase 'link-gap' 75
    Run-Phase 'before'
    Run-Phase 'after'
    $originalPid = $server.Id
    Stop-QaServer
    Start-QaServer $false
    Write-Output "PASS isolated MySQL restarted from PID $originalPid to $($server.Id) on the same data directory; starting a new application worker"
    Run-Phase 'recover'
} finally {
    Stop-QaServer
    $resolved = (Resolve-Path -LiteralPath $directory).Path
    if ([IO.Path]::GetDirectoryName($resolved) -ne $tempRoot -or [IO.Path]::GetFileName($resolved) -ne "card-plan-commit-$token") {
        throw 'Unexpected cleanup path.'
    }
    for ($attempt = 1; $attempt -le 5; $attempt++) {
        try {
            Remove-Item -LiteralPath $resolved -Recurse -Force -ErrorAction Stop
            break
        } catch {
            if ($attempt -eq 5) { throw }
            Start-Sleep -Milliseconds 400
        }
    }
}
