# Run the Windows entry point with both HTTP clients stubbed. No mic or network.
$ErrorActionPreference = "Stop"
$env:TALK_AUTO_LISTEN = "0"
$env:XAI_API_KEY = "test-only"
function Invoke-WebRequest {
    $calls.Local++
    throw "Simulated local outage"
}
function curl.exe {
    $calls.Cloud++
    return "503"
}
function Test-Route($Engine, $Fallback, $Local, $Cloud) {
    $env:TTS_ENGINE = $Engine
    $env:TTS_ALLOW_XAI_FALLBACK = $Fallback
    $calls = @{Local = 0; Cloud = 0}
    & "$PSScriptRoot/../windows/talk.ps1" speak "Test" "en" 6>$null
    if ($calls.Local -ne $Local -or $calls.Cloud -ne $Cloud) {
        throw "Unexpected requests for engine '$Engine' and fallback '$Fallback'. Local=$($calls.Local) Cloud=$($calls.Cloud)"
    }
}
Test-Route "" "" 1 0
Test-Route "supertonic" "0" 1 0
Test-Route "supertonic" "1" 1 1
Test-Route "xai" "" 0 1
Test-Route "unknown" "1" 0 0
Write-Output "Windows provider routing passed"
