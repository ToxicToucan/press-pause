# Pokka.xcframework is made from the folder pokka by its build-ios.sh, before the pods are installed.
Pod::Spec.new do |s|
  s.name           = 'PokkaModule'
  s.version        = '1.0.0'
  s.summary        = 'Runs the Pokka voice on the iPhone itself'
  s.license        = 'PolyForm Strict 1.0.0'
  s.author         = 'Press Pause'
  s.homepage       = 'https://github.com/ToxicToucan/press-pause'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.{h,swift}'
  s.public_header_files = 'pokka.h'
  s.vendored_frameworks = 'Pokka.xcframework'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
