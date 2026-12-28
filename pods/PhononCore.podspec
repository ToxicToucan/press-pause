# The library that runs the Phonon voice, as its makers release it. What is inside it, with the
# licenses, is in scripts/licenses/phonon-core.json: run scripts/phonon-licenses.py after a new version.
Pod::Spec.new do |spec|
  version = '0.10.2'
  spec.name = 'PhononCore'
  spec.version = version
  spec.summary = 'Phonon text to speech, from the releases of gradium-ai/xn-ptts.'
  spec.homepage = 'https://github.com/gradium-ai/xn-ptts'
  spec.license = { :type => 'MIT OR Apache-2.0', :text => 'https://github.com/gradium-ai/xn-ptts/blob/main/LICENSE-MIT' }
  spec.authors = 'Gradium'
  # The voice needs iOS 18. The app runs on older ones and leaves it out there.
  spec.platform = :ios, '16.4'
  spec.source = {
    :http => "https://github.com/gradium-ai/xn-ptts/releases/download/v#{version}/PhononCore.xcframework.zip",
    :type => 'zip',
    :sha256 => '92a4c1c154f311deed11eb7c4c4d6e58ccb6e72c122da10d1c6e3f8c5a2ac648',
  }
  spec.vendored_frameworks = 'PhononCore.xcframework'
  spec.frameworks = 'CoreML', 'CoreVideo', 'Accelerate'
end
