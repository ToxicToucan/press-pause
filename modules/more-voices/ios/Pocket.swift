import Foundation
import PocketVoice

/// Pocket TTS, with the models that remember what was said by themselves. They leave the graphics chip
/// alone, because iOS keeps that from an app while the phone is locked. All of it runs on the processor:
/// on the owner's iPhone Duo that took 183 MB at most instead of 445 with the Neural Engine, and was quicker.
@available(iOS 18.0, *)
final class Pocket: OpenVoice {
  private let pocket: PocketTtsManager

  static func prepare(_ folder: URL) async throws { _ = try await Pocket(folder) }

  init(_ folder: URL) async throws {
    pocket = PocketTtsManager(language: .english, directory: folder, placement: .aneState, computeUnits: .uniform(.cpuOnly))
    try await pocket.initialize()
  }

  func say(_ text: String, by speaker: String, until ending: Ending) async throws -> [Float] {
    // The same words then always sound the same.
    let session = try await pocket.makeSession(voice: speaker, seed: 0)
    session.enqueue(text)
    session.finish()
    var sound: [Float] = []
    for try await frame in session.frames {
      if ending.isAsked {
        await session.cancel()
        break
      }
      sound += frame.samples
    }
    return sound
  }

  func close() async {}
}
