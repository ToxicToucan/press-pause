import FluidAudio
import Foundation

/// Pocket TTS through Core ML, with Kyutai's English voices. Its files here can run without the
/// graphics chip, which iOS keeps from an app in the background.
final class Pocket: Engine {
  private static let revision = "c2e998e269e4d4b51f74061faddb8450cd8f9a9a"
  private let units: PocketTtsComputeUnits
  private let folder = home.appending(path: "pocket")
  private let isWhole = home.appending(path: "pocket.whole")
  private var pocket: PocketTtsManager?

  init(isNeural: Bool) {
    units = isNeural ? .default : .uniform(.cpuOnly)
    ModelRegistry.revisionOverrides = [Repo.pocketTts.remotePath: Self.revision]
  }

  func isDownloaded() -> Bool { FileManager.default.fileExists(atPath: isWhole.path) }

  func download(_ progress: @escaping @Sendable (Double) -> Void) async throws {
    _ = try await PocketTtsResourceDownloader.ensureModels(
      language: .english, directory: folder, placement: .aneState,
      progressHandler: { progress($0.fractionCompleted) })
    try Data().write(to: isWhole)
  }

  func open() async throws {
    // This voice is CC0. Cosette and Jean may not be used in an app that is sold.
    let made = PocketTtsManager(
      defaultVoice: "caro_davy", language: .english, directory: folder, placement: .aneState, computeUnits: units)
    try await made.initialize()
    pocket = made
  }

  func say(_ line: Line, began: @escaping @Sendable () -> Void) async throws -> [Float] {
    guard let pocket else { throw Problem("The voice isn't open.") }
    var sound: [Float] = []
    for try await frame in try await pocket.synthesizeStreaming(text: line.text) {
      if sound.isEmpty { began() }
      sound += frame.samples
    }
    return sound
  }

  func close() async { pocket = nil }
}
