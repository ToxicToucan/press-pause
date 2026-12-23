# The part of ONNX Runtime that runs voices, from Microsoft's own NuGet package. The usual place,
# download.onnxruntime.ai, had a certificate for another name on 2026-12-23, and this one has a
# fingerprint to check. The version has to match onnxruntime-react-native in package.json.
Pod::Spec.new do |spec|
  version = '1.24.3'
  spec.name = 'onnxruntime-c'
  spec.version = version
  spec.summary = 'ONNX Runtime for iOS, from the Microsoft.ML.OnnxRuntime NuGet package.'
  spec.homepage = 'https://github.com/microsoft/onnxruntime'
  spec.license = { :type => 'MIT', :file => 'LICENSE' }
  spec.authors = { 'ONNX Runtime' => 'onnxruntime@microsoft.com' }
  spec.platform = :ios, '15.1'
  spec.source = {
    :http => "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/#{version}/microsoft.ml.onnxruntime.#{version}.nupkg",
    :type => 'zip',
    :sha256 => 'e4ab3b236c1b803e1e7167fe9a75caa1b82a2fd4ae82abbd130937c07517bcdb',
  }
  spec.prepare_command = <<-CMD
    set -e
    unzip -qo runtimes/ios/native/onnxruntime.xcframework.zip
    mkdir -p Headers
    cp onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers/*.h Headers/
    rm -rf runtimes build buildTransitive
  CMD
  spec.static_framework = true
  spec.vendored_frameworks = 'onnxruntime.xcframework'
  spec.source_files = 'Headers/*.h'
  spec.preserve_paths = 'LICENSE', 'ThirdPartyNotices.txt'
  spec.library = 'c++'
  spec.weak_framework = 'CoreML'
end
