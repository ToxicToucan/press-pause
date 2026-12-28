<# :
@echo off
rem Double-click to make a list of your Steam games for Press Pause. See docs/IMPORT.md.
title Steam games
set "SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression ((Get-Content -LiteralPath $env:SELF -Raw))"
echo.
pause
exit /b
#>
# Asks Steam, with your own key, which games you have. The key is never saved, and goes only to Steam.
$ErrorActionPreference = 'Stop'
$steam = 'https://api.steampowered.com'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072

function Stop-With($words) { throw [InvalidOperationException]$words }

function Ask-Steam($path) {
  $web = New-Object Net.WebClient
  $web.Encoding = [Text.Encoding]::UTF8
  try {
    return $web.DownloadString("$steam/$path") | ConvertFrom-Json
  } catch {
    # The address has the key in it, so it is never shown.
    $answer = $_.Exception.GetBaseException()
    $code = if ($answer -is [Net.WebException] -and $answer.Response) { [int]$answer.Response.StatusCode } else { 0 }
    if ($code -eq 401 -or $code -eq 403) { Stop-With 'Steam did not accept that key. Copy it again from https://steamcommunity.com/dev/apikey' }
    if ($code -eq 429) { Stop-With 'Steam wants a break. Try again in a few minutes.' }
    if ($code) { Stop-With "Steam answered with error $code. Try again later." }
    Stop-With 'Steam could not be reached. Check your internet connection and try again.'
  }
}

try {
  Write-Host 'This makes a list of your Steam games for Press Pause.'
  Write-Host ''
  Write-Host '1. Your own Steam key. Steam shows it at https://steamcommunity.com/dev/apikey'
  Write-Host '   Treat it like a password. It stays hidden here and is not saved.'
  $typed = Read-Host '   Paste the key and press Enter' -AsSecureString
  $key = (New-Object Net.NetworkCredential('', $typed)).Password.Trim()
  if ($key -notmatch '^[0-9A-Fa-f]{32}$') { Stop-With 'That is not a Steam key. It has 32 letters and numbers.' }

  Write-Host ''
  Write-Host '2. Your Steam profile. Open it in Steam, right-click the page and pick Copy Page URL.'
  $who = (Read-Host '   Paste the link and press Enter').Trim().TrimEnd('/')
  if ($who -match '(?:^|/profiles/)(\d{17})(?:$|[/?])') {
    $id = $Matches[1]
  } elseif ($who -match '(?:^|/id/)([\w-]+)(?:$|[/?])') {
    $found = (Ask-Steam "ISteamUser/ResolveVanityURL/v1/?key=$key&vanityurl=$($Matches[1])").response
    if ($found.success -ne 1) { Stop-With 'Steam knows no profile with that link.' }
    $id = $found.steamid
  } else { Stop-With 'That is not a link to a Steam profile.' }

  $games = @((Ask-Steam "IPlayerService/GetOwnedGames/v1/?key=$key&steamid=$id&include_appinfo=1&include_played_free_games=1").response.games | Where-Object { $_.name })
  if ($games.Count -eq 0) {
    Stop-With 'Steam sent no games. Use the key and the profile of the same account, or set Game details to Public in Steam under Edit Profile, Privacy Settings.'
  }
  $plain = [Globalization.CultureInfo]::InvariantCulture
  $folder = [Environment]::GetFolderPath('Desktop')
  $file = Join-Path $folder 'steam-games.csv'
  $games | Sort-Object name | ForEach-Object {
    [pscustomobject][ordered]@{
      'Title' = $_.name
      'Platform' = 'PC'
      'Store' = 'Steam'
      'Format' = 'Digital'
      'Ownership' = 'Owned'
      'Hours played' = if ($_.playtime_forever) { ([math]::Max(0.1, $_.playtime_forever / 60)).ToString('0.0', $plain) } else { '' }
    }
  } | Export-Csv -LiteralPath $file -NoTypeInformation -Encoding UTF8
  Write-Host ''
  Write-Host "Done. $($games.Count) games are in steam-games.csv on your desktop."
  Write-Host 'Send it to your iPhone and open it with Press Pause.'
} catch {
  Write-Host ''
  Write-Host $(if ($_.Exception -is [InvalidOperationException]) { $_.Exception.Message } else { 'The list could not be saved. Close steam-games.csv if it is open and try again.' })
}
