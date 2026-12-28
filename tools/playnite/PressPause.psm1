# Writes the games in Playnite to a list that Press Pause can open. It only reads, and sends nothing anywhere.

function GetMainMenuItems() {
  param($getMainMenuItemsArgs)
  $item = New-Object Playnite.SDK.Plugins.ScriptMainMenuItem
  $item.Description = 'Export games for Press Pause'
  $item.FunctionName = 'Export-PressPause'
  $item.MenuSection = '@'
  return $item
}

function Get-PressPauseRow($game) {
  $plain = [Globalization.CultureInfo]::InvariantCulture
  $platform = @($game.Platforms | Where-Object { $_ })[0].Name
  if ($platform -match '^PC \(') { $platform = 'PC' }
  $status = $game.CompletionStatus.Name
  if (-not $status -and $game.Playtime -gt 0) { $status = 'Played' }
  [pscustomobject][ordered]@{
    'Title' = $game.Name
    'Platform' = $platform
    'Store' = $game.Source.Name
    'Status' = $status
    # Playnite counts seconds.
    'Hours played' = if ($game.Playtime -gt 0) { ([math]::Max(0.1, $game.Playtime / 3600)).ToString('0.0', $plain) } else { '' }
    'Stars' = if ($null -ne $game.UserScore) { "$($game.UserScore)/100" } else { '' }
    'Favorite' = if ($game.Favorite) { 'Yes' } else { '' }
    'Release year' = $game.ReleaseYear
  }
}

function Export-PressPause {
  param($scriptMainMenuItemActionArgs)
  $file = $PlayniteApi.Dialogs.SaveFile('Games list|*.csv')
  if (-not $file) { return }
  # What is hidden in Playnite stays there.
  $games = @($PlayniteApi.Database.Games | Where-Object { $_.Name -and -not $_.Hidden } | Sort-Object Name)
  try {
    $games | ForEach-Object { Get-PressPauseRow $_ } | Export-Csv -LiteralPath $file -NoTypeInformation -Encoding UTF8 -ErrorAction Stop
    $PlayniteApi.Dialogs.ShowMessage("$($games.Count) games are in the list. Send it to your iPhone and open it with Press Pause.") | Out-Null
  } catch {
    $PlayniteApi.Dialogs.ShowErrorMessage('The list could not be saved. Close the file if it is open and try again.', 'Press Pause') | Out-Null
  }
}

Export-ModuleMember -Function GetMainMenuItems, Export-PressPause
