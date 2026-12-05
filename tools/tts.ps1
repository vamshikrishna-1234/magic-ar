# Text-to-speech with the Windows "Microsoft Heera/Ravi - English (India)" voices (WinRT OneCore).
# Must run in Windows PowerShell 5.1 (powershell.exe), not pwsh.
# Usage: powershell -NoProfile -File tts.ps1 -InFile lines.tsv -Voice Heera -Rate 0.9
# lines.tsv: one "<output.wav>\t<text>" per line (UTF-8).
param([string]$InFile, [string]$Voice = 'Heera', [double]$Rate = 0.9)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Await($op, [Type]$type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $task.Wait(-1)
  $task.Result
}
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$v = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.DisplayName -like "*$Voice*" } | Select-Object -First 1
if (-not $v) { throw "Voice $Voice not installed" }
$synth.Voice = $v
$synth.Options.SpeakingRate = $Rate
foreach ($line in [IO.File]::ReadAllLines($InFile, [Text.Encoding]::UTF8)) {
  if (-not $line.Trim()) { continue }
  $parts = $line.Split("`t", 2)
  $stream = Await ($synth.SynthesizeTextToStreamAsync($parts[1])) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $size = [uint32]$stream.Size
  $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
  $null = Await ($reader.LoadAsync($size)) ([uint32])
  $bytes = New-Object byte[] $size
  $reader.ReadBytes($bytes)
  [IO.File]::WriteAllBytes($parts[0], $bytes)
  $reader.Dispose(); $stream.Dispose()
  Write-Output "wrote $($parts[0])"
}
