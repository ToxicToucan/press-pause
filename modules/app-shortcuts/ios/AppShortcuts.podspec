Pod::Spec.new do |s|
  s.name           = 'AppShortcuts'
  s.version        = '1.0.0'
  s.summary        = 'Hands on what Siri, Shortcuts and the Action button asked for'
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
