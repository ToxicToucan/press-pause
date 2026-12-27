# The part of Argmax's library that runs Qwen3 TTS. Their package has it in two modules, and here they are one.
Pod::Spec.new do |spec|
  commit = '65e902c3126d23ee1c0bfe1bbecea5216b108a68'
  spec.name = 'TTSKit'
  spec.version = '1.0.0'
  spec.summary = 'Qwen3 text to speech on Core ML, from argmaxinc/argmax-oss-swift.'
  spec.homepage = 'https://github.com/argmaxinc/argmax-oss-swift'
  spec.license = { :type => 'MIT', :file => 'LICENSE' }
  spec.authors = 'Argmax'
  # The voice needs iOS 18. The app runs on older ones and leaves it out there.
  spec.platform = :ios, '16.4'
  spec.swift_version = '5.10'
  spec.source = { :http => "https://codeload.github.com/argmaxinc/argmax-oss-swift/tar.gz/#{commit}", :type => 'tgz' }
  spec.prepare_command = <<~'SH'
    set -e
    find Sources/ArgmaxCore Sources/TTSKit -name '*.swift' -exec perl -ni -e \
      's/^package extension/extension/; print unless /^(\@\w+ )?import ArgmaxCore$/' {} +
  SH
  spec.source_files = 'Sources/{ArgmaxCore,TTSKit}/**/*.swift'
  spec.frameworks = 'CoreML', 'Accelerate', 'AVFoundation', 'CryptoKit', 'Network'
end
