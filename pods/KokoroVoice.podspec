# The part of kokoro-coreml that runs Kokoro on the processor and the Neural Engine. Left out are its
# downloads, its word lists, and its quickest part: that one needs the graphics chip, which iOS keeps from
# an app while the phone is locked, and has code for parts of iOS that aren't open to apps.
# Rest.swift stands in for what the kept files take from the others.
Pod::Spec.new do |spec|
  commit = '44bb6cd15af3cc07f6139798b86e91ab73949847'
  spec.name = 'KokoroVoice'
  spec.version = '1.0.0'
  spec.summary = 'Kokoro text to speech on Core ML, from mattmireles/kokoro-coreml.'
  spec.homepage = 'https://github.com/mattmireles/kokoro-coreml'
  spec.license = { :type => 'Apache-2.0', :file => 'LICENSE' }
  spec.authors = 'Matt Mireles'
  # The voice needs iOS 18. The app runs on older ones and leaves it out there.
  spec.platform = :ios, '16.4'
  spec.swift_version = '5.9'
  spec.source = { :http => "https://codeload.github.com/mattmireles/kokoro-coreml/tar.gz/#{commit}", :type => 'tgz' }
  spec.prepare_command = <<~'SH'
    set -e
    from=swift/Sources/KokoroPipeline
    rm -rf Kokoro && mkdir Kokoro
    for name in AlignmentBuilder BucketSelector FoldedGenerator HarmonicSource KokoroSynthesisExecutor \
      MLMultiArrayHelpers PcmJoiner SplitDuration TensorDebugDump; do cp $from/$name.swift Kokoro; done
    # Its own way to open the models would need the parts left out.
    sed '/^\/\/ MARK: - Pipeline$/,/^\/\/ MARK: - Errors$/d' $from/KokoroPipeline.swift > Kokoro/Constants.swift
    grep -q 'enum PipelineError' Kokoro/Constants.swift
    ! grep -q 'class KokoroPipeline' Kokoro/Constants.swift
    cat > Kokoro/Rest.swift <<'SWIFT'
    import CoreML
    import Foundation

    enum KokoroPipeline {
      static func selectDurationChoice(_ choices: [DurationModelChoice], actualTokens: Int) throws -> DurationModelChoice {
        if let choice = choices.first(where: { actualTokens <= $0.tokenLength }) { return choice }
        throw PipelineError.inputTooLong(tokens: actualTokens, maxTokens: choices.map(\.tokenLength).max() ?? 0)
      }
    }

    /// The part for the graphics chip. There is never one, so the Neural Engine does its work.
    final class HybridGenerator {
      struct Plan { let extra2 = 0 }
      static let requested = false
      static func recordFailure(_ error: Error) {}
      let geometry = FoldGeometry(rows: 1, core: 1, halo: 0)
      let plan = Plan()
      private init() {}
      func synthesize(xPre: MLMultiArray, validXPreFrames: Int, har: [Float], harFrames: Int, refS: [Float]) throws -> [Float] {
        throw PipelineError.modelNotLoaded("The part for the graphics chip is left out.")
      }
    }
    SWIFT
  SH
  spec.source_files = 'Kokoro/*.swift'
  spec.frameworks = 'CoreML', 'Accelerate'
end
