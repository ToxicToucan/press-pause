Pod::Spec.new do |s|
  s.name           = 'MoreVoices'
  s.version        = '1.0.0'
  s.summary        = 'Runs the Kokoro and Pocket voices for Listen on the phone itself'
  s.license        = 'PolyForm Strict 1.0.0'
  s.author         = 'Press Pause'
  s.homepage       = 'https://github.com/ToxicToucan/press-pause'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.dependency 'KokoroVoice'
  s.dependency 'PocketVoice'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
