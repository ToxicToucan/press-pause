import Foundation
import TTSKit

/// Qwen3 TTS with 0.6 billion numbers, through Argmax's TTSKit. It runs on the processor and the Neural Engine.
@available(iOS 18.0, *)
final class Qwen: OpenVoice {
  private let qwen: TTSKit

  /// Everything it needs is in `folder`, so it never goes online. It keeps no log.
  private static func make(_ folder: URL) async throws -> TTSKit {
    try await TTSKit(
      TTSKitConfig(
        model: .qwen3TTS_0_6b, modelFolder: folder, tokenizerFolder: folder.appendingPathComponent("tokenizer"),
        verbose: false, download: false, load: false, seed: 0))
  }

  /// One model after another, or iOS may end the app for the memory they take together.
  static func prepare(_ folder: URL) async throws { try await make(folder).prewarmModels() }

  init(_ folder: URL) async throws {
    qwen = try await Self.make(folder)
    try await qwen.loadModels()
  }

  func say(_ text: String, by speaker: String, until ending: Ending) async throws -> [Float] {
    guard let name = Qwen3Speaker(rawValue: speaker) else { throw VoiceProblem("Qwen3 has no \(speaker).") }
    let result = try await qwen.generate(text: text, speaker: name, options: GenerationOptions(concurrentWorkerCount: 1)) { _ in
      !ending.isAsked
    }
    guard result.sampleRate == 24_000 else { throw VoiceProblem("Qwen3 talks at \(result.sampleRate) samples a second.") }
    return result.audio
  }

  func close() async { await qwen.unloadModels() }
}
