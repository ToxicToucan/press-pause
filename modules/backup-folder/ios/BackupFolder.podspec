Pod::Spec.new do |s|
  s.name           = 'BackupFolder'
  s.version        = '1.0.0'
  s.summary        = 'Puts backups in a folder the player picked, also after the app was closed'
  s.license        = 'PolyForm Strict 1.0.0'
  s.author         = 'Press Pause'
  s.homepage       = 'https://github.com/ToxicToucan/press-pause'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
