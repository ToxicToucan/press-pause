# The part of FluidAudio that runs Pocket TTS. All of FluidAudio is many times larger, with voices, word lists
# and downloads the app has no use for. So only the files for Pocket are built, and Rest.swift stands in for
# what they take from the others. A new version of FluidAudio may need more in it.
Pod::Spec.new do |spec|
  commit = '7e73ea3099706a21cf06e478c4440d1e9cdd0830'
  spec.name = 'PocketVoice'
  spec.version = '1.0.0'
  spec.summary = 'Pocket text to speech on Core ML, from FluidInference/FluidAudio.'
  spec.homepage = 'https://github.com/FluidInference/FluidAudio'
  spec.license = { :type => 'Apache-2.0', :file => 'LICENSE' }
  spec.authors = 'FluidInference'
  # The voice needs iOS 18. The app runs on older ones and leaves it out there.
  spec.platform = :ios, '16.4'
  spec.swift_version = '6.0'
  spec.source = { :http => "https://codeload.github.com/FluidInference/FluidAudio/tar.gz/#{commit}", :type => 'tgz' }
  spec.prepare_command = <<~'SH'
    set -e
    from=Sources/FluidAudio
    rm -rf Pocket && mkdir Pocket
    find $from/TTS/PocketTTS -name '*.swift' -not -path '*/Small/*' -not -path '*/Phonon/*' \
      -not -name PocketTtsVoiceCloner.swift -not -name PocketTtsResourceDownloader.swift -exec cp {} Pocket \;
    cp $from/TTS/Shared/AudioPostProcessor.swift Pocket
    cat > Pocket/Rest.swift <<'SWIFT'
    @preconcurrency import CoreML
    import Foundation

    /// Says nothing, so no words of the journal end up in a log.
    struct AppLogger: Sendable {
      init(subsystem: String = "", category: String) {}
      func debug(_ message: @autoclosure () -> String) {}
      func info(_ message: @autoclosure () -> String) {}
      func notice(_ message: @autoclosure () -> String) {}
      func warning(_ message: @autoclosure () -> String) {}
      func error(_ message: @autoclosure () -> String) {}
    }

    enum ModelNames {
      enum PocketTTS {
        enum StateFunction {
          static let prefill = "prefill"
          static let generate = "generate"
        }
        static let condStepFile = "cond_step.mlmodelc"
        static let condPrefillFile = "cond_prefill.mlmodelc"
        static let condPrefillAneFile = "cond_prefill_ane.mlmodelc"
        static let flowlmStepAneFile = "flowlm_step_ane.mlmodelc"
        static let flowDecoderFusedFile = "flow_decoder_fused.mlmodelc"
        static let pocketStateFile = "pocket_state.mlmodelc"
        static let mimiDecoderFile = "mimi_decoder.mlmodelc"
        static let mimiEncoderFile = "mimi_encoderv2.mlmodelc"
        static let mimiEncoderV3File = "mimi_encoderv3.mlmodelc"
        static let constantsBinDir = "constants_bin"
        static let speakerProjWeightFile = "speaker_proj_weight.bin"
        static let encoderRecoverPinvFile = "encoder_recover_pinv.bin"
        static func flowlmStepFile(precision: PocketTtsPrecision) -> String { "flowlm_step.mlmodelc" }
      }
    }

    /// The app downloads and checks the files by itself, so the given folder is the voice.
    enum PocketTtsResourceDownloader {
      static func ensureModels(
        language: PocketTtsLanguage, directory: URL?, precision: PocketTtsPrecision, placement: PocketTtsModelPlacement
      ) async throws -> URL {
        guard let directory else { throw PocketTTSError.modelNotFound("No folder was given.") }
        return directory
      }
      static func ensureVoice(_ voice: String, language: PocketTtsLanguage, languageRoot: URL) async throws -> PocketTtsVoiceData {
        try PocketTtsConstantsLoader.loadVoice(voice, from: languageRoot)
      }
      static func ensurePackMimiEncoder(language: PocketTtsLanguage, directory: URL?) async throws -> URL? { nil }
      static func ensureMimiEncoder(directory: URL?) async throws -> URL {
        throw PocketTTSError.modelNotFound("Copying a voice is left out.")
      }
    }

    /// Copying someone's voice is left out on purpose.
    enum PocketTtsVoiceCloner {
      struct SpeakerProjection: Sendable {
        let encoderRecoverPinv: [Float]
        let targetProj: [Float]
      }
      static func cloneVoice(from url: URL, using encoder: MLModel, projection: SpeakerProjection?) throws -> PocketTtsVoiceData {
        throw PocketTTSError.modelNotFound("Copying a voice is left out.")
      }
      static func cloneVoice(from samples: [Float], using encoder: MLModel, projection: SpeakerProjection?) throws -> PocketTtsVoiceData {
        throw PocketTTSError.modelNotFound("Copying a voice is left out.")
      }
      static func saveVoice(_ voice: PocketTtsVoiceData, to url: URL) throws {
        throw PocketTTSError.modelNotFound("Copying a voice is left out.")
      }
      static func loadVoice(from url: URL) throws -> PocketTtsVoiceData {
        throw PocketTTSError.modelNotFound("Copying a voice is left out.")
      }
    }

    /// Listen gets the sound as numbers and makes its own file.
    enum AudioWAV {
      static func data(from samples: [Float], sampleRate: Double, normalize: Bool = true) throws -> Data { Data() }
    }

    extension MLModel {
      func compatPrediction(from input: MLFeatureProvider, options: MLPredictionOptions) async throws -> MLFeatureProvider {
        guard #available(iOS 17.0, *) else { throw PocketTTSError.processingFailed("This voice needs iOS 18.") }
        return try await prediction(from: input, options: options)
      }
    }
    SWIFT
  SH
  spec.source_files = 'Pocket/*.swift'
  spec.frameworks = 'CoreML', 'Accelerate'
  spec.pod_target_xcconfig = { 'SWIFT_ACTIVE_COMPILATION_CONDITIONS' => '$(inherited) TTS' }
end
