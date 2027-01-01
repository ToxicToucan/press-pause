import CoreML
import Foundation
import KokoroVoice

/// Kokoro in six models, on the processor and the Neural Engine. It needs its words as numbers for sounds, and
/// a style for the speaker. None of it runs on the graphics chip, because iOS keeps that from an app while the
/// phone is locked.
@available(iOS 18.0, *)
final class Kokoro: OpenVoice {
  /// The most numbers it takes at a time, with one at each end, and the longest sound it makes of them.
  private static let longest = 128
  private static let seconds = 15
  /// What it learned about the hum in a voice, from runtime/hnsf_weights.json of the same version.
  private static let weights: [Float] = [
    -0.08154186606407166, -0.1851966679096222, -0.18263398110866547, -0.17837205529212952, -0.09873894602060318,
    0.0826403945684433, 0.08743999153375626, -0.39068546891212463, -0.5477443337440491,
  ]
  private static let bias: Float = -0.02945026010274887

  private let models: Models

  static func prepare(_ folder: URL) async throws {
    try CompiledModels.make(in: folder)
    _ = try Models(folder)
    try CompiledModels.finish(folder)
  }

  init(_ folder: URL) async throws { models = try Models(folder) }

  func say(_ line: Line, until ending: Ending) async throws -> Spoken {
    var parts: [[Float]] = []
    var timing: [Int32] = []
    // Two pieces lie over each other for a moment, so the sound has no click where they meet.
    let overlap = Int(24.0 * PcmJoiner.defaultCrossfadeMs)
    var end = 0
    for piece in line.pieces {
      if ending.isAsked { return Spoken() }
      let framed = [0] + piece.numbers + [0]
      guard framed.count <= Self.longest else { throw VoiceProblem("Too much for Kokoro to say in one go.") }
      let rest = [Int32](repeating: 0, count: Self.longest - framed.count)
      let request = KokoroSynthesisRequest(
        inputIds: framed + rest, attentionMask: [Int32](repeating: 1, count: framed.count) + rest, refS: piece.style)
      var dump: TensorDumpWriter?
      let made = try executeKokoroSynthesis(
        request: request, modelProvider: models, linearWeights: Self.weights, linearBias: Self.bias, tensorDump: &dump
      )
      let sound = made.audio
      guard sound.allSatisfy(\.isFinite) else { throw VoiceProblem("Kokoro made a sound that can't be played.") }
      let start = end - min(overlap, end, sound.count)
      timing += [Int32(start), Int32(made.tokenDurationFrames.count)] + made.tokenDurationFrames.map(Int32.init)
      end = start + sound.count
      parts.append(sound)
    }
    return Spoken(samples: PcmJoiner.join(segments: parts), timing: timing)
  }

  func close() async {}

  /// All of them open, so no line waits for one.
  private final class Models: KokoroModelProvider {
    private let duration: SplitDuration
    private let melody: SplitF0N
    private let decoder: MLModel
    private let generator: MLModel
    private let choice: DurationModelChoice

    init(_ folder: URL) throws {
      func open(_ name: String, on units: MLComputeUnits) throws -> MLModel {
        let settings = MLModelConfiguration()
        settings.computeUnits = units
        return try MLModel(contentsOf: CompiledModels.place(of: name, in: folder), configuration: settings)
      }
      duration = SplitDuration(
        front: try open("kokoro_duration_ane_front_t128", on: SplitDuration.frontComputeUnits),
        back: try open("kokoro_duration_back_t128", on: SplitDuration.backComputeUnits))
      melody = SplitF0N(
        front: try open("kokoro_f0ntrain_front_t600", on: SplitF0N.frontComputeUnits),
        back: try open("kokoro_f0ntrain_ane_back_t600", on: SplitF0N.backComputeUnits))
      decoder = try open("kokoro_decoder_pre_15s", on: .cpuAndNeuralEngine)
      generator = try open("kokoro_generator_fold_poly_15s", on: .cpuAndNeuralEngine)
      choice = DurationModelChoice(
        cacheKey: "padded", tokenLength: Kokoro.longest, packageURL: folder, requiresAttentionMask: true, allowsPadding: true)
    }

    func durationModelChoices() -> [DurationModelChoice] { [choice] }
    func availableBucketSeconds() -> [Int] { [Kokoro.seconds] }
    func splitDuration(choice: DurationModelChoice) -> SplitDuration? { duration }
    func splitF0N(tFrames: Int) -> SplitF0N? { melody }
    func decoderPreModel(bucketSec: Int) -> MLModel { decoder }
    func foldedGeneratorModel(bucketSec: Int) -> MLModel? { generator }
    // Only asked for where one of those above is missing.
    func durationModel(choice: DurationModelChoice) throws -> MLModel { throw VoiceProblem("Kokoro has no such part.") }
    func f0ntrainModel(tFrames: Int) throws -> MLModel { throw VoiceProblem("Kokoro has no such part.") }
    func generatorModel(bucketSec: Int) throws -> MLModel { throw VoiceProblem("Kokoro has no such part.") }
  }
}
