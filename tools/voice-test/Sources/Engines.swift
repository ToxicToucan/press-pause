import CoreML
import CryptoKit
import Foundation
import KokoroPipeline
import KokoroTTS
import PhononCore
import TTSKit

/// A voice in the test. Each is opened, used and closed by one task at a time.
protocol Engine: AnyObject {
  func isDownloaded() -> Bool
  func download(_ progress: @escaping @Sendable (Double) -> Void) async throws
  func open() async throws
  /// The sound of one line at 24,000 a second. `began` is called when the first part of it is there.
  func say(_ line: Line, began: @escaping @Sendable () -> Void) async throws -> [Float]
  func close() async
}

enum Voice: String, CaseIterable, Identifiable {
  case pokkaBritishMan, pokkaBritishWoman, pokkaAmericanMan, pokkaAmericanWoman
  case phonon, phononNeural, pocket, pocketNeural, kokoro, kokoroCoreML, qwen

  var id: String { rawValue }

  var name: String {
    switch self {
    case .pokkaBritishMan: "Pokka Mini, British man"
    case .pokkaBritishWoman: "Pokka Mini, British woman"
    case .pokkaAmericanMan: "Pokka Mini, American man"
    case .pokkaAmericanWoman: "Pokka Mini, American woman"
    case .phonon: "Phonon, processor"
    case .phononNeural: "Phonon, Neural Engine"
    case .pocket: "Pocket, processor"
    case .pocketNeural: "Pocket, Neural Engine"
    case .kokoro: "Kokoro, as in Listen"
    case .kokoroCoreML: "Kokoro, Core ML"
    case .qwen: "Qwen3 0.6B"
    }
  }

  var size: String {
    switch self {
    case .pokkaBritishMan, .pokkaBritishWoman, .pokkaAmericanMan, .pokkaAmericanWoman:
      "156 MB, one download for all four"
    case .phonon, .phononNeural: "96 MB, one download for both"
    case .pocket, .pocketNeural: "400 MB, one download for both"
    case .kokoro: "114 MB"
    case .kokoroCoreML: "210 MB"
    case .qwen: "1.1 GB"
    }
  }

  func make() -> Engine {
    switch self {
    case .pokkaBritishMan: PokkaMini(speaker: "en-gb-m2")
    case .pokkaBritishWoman: PokkaMini(speaker: "en-gb-f")
    case .pokkaAmericanMan: PokkaMini(speaker: "en-us-m")
    case .pokkaAmericanWoman: PokkaMini(speaker: "en-us-f")
    case .phonon: Phonon(unit: PTTS_UNIT_CPU)
    case .phononNeural: Phonon(unit: PTTS_UNIT_ANE)
    case .pocket: Pocket(isNeural: false)
    case .pocketNeural: Pocket(isNeural: true)
    case .kokoro: KokoroInListen()
    case .kokoroCoreML: KokoroCoreML()
    case .qwen: Qwen()
    }
  }
}

private let files = FileManager.default
/// Not in Caches, so iOS doesn't clear a voice between two tests.
let home: URL = {
  var folder = URL.applicationSupportDirectory.appending(path: "voices")
  try? files.createDirectory(at: folder, withIntermediateDirectories: true)
  var values = URLResourceValues()
  values.isExcludedFromBackup = true
  try? folder.setResourceValues(values)
  return folder
}()

/// Fetches one file and checks that it is the right one.
func fetch(_ address: String, sha256: String, to place: URL, _ progress: @escaping @Sendable (Double) -> Void) async throws {
  let watcher = Watcher(progress)
  let (file, answer) = try await URLSession.shared.download(from: URL(string: address)!, delegate: watcher)
  defer { try? files.removeItem(at: file) }
  guard (answer as? HTTPURLResponse)?.statusCode == 200 else { throw Problem("The download was refused.") }
  let digest = SHA256.hash(data: try Data(contentsOf: file, options: .alwaysMapped))
  guard digest.map({ String(format: "%02x", $0) }).joined() == sha256 else { throw Problem("The download isn't the right file.") }
  try? files.removeItem(at: place)
  try files.moveItem(at: file, to: place)
}

private final class Watcher: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
  private let progress: @Sendable (Double) -> Void
  private var watching: NSKeyValueObservation?
  init(_ progress: @escaping @Sendable (Double) -> Void) { self.progress = progress }

  func urlSession(_ session: URLSession, didCreateTask task: URLSessionTask) {
    watching = task.progress.observe(\.fractionCompleted) { [progress] now, _ in progress(now.fractionCompleted) }
  }
}

// MARK: - Phonon

final class Phonon: Engine {
  private let unit: Int32
  private let folder = home.appending(path: "phonon")
  private var handle: OpaquePointer?

  init(unit: Int32) { self.unit = unit }

  func isDownloaded() -> Bool { files.fileExists(atPath: folder.appending(path: "voices/Zoey.safetensors").path) }

  func download(_ progress: @escaping @Sendable (Double) -> Void) async throws {
    let zip = home.appending(path: "phonon.zip")
    try await fetch(
      "https://github.com/gradium-ai/xn-ptts/releases/download/v0.10.2/phonon-31m-en-coreml.zip",
      sha256: "4019f3cda8e9922872243e5fdbcf33b359ff47f09b66050d7715f993450a4d14", to: zip, progress)
    try PhononFiles.unpack(zip, into: folder, speakers: ["Zoey"])
  }

  func open() async throws {
    guard let made = ptts_new(folder.path, UInt32(unit), "en") else { throw PhononProblem(nil) }
    handle = made
    guard ptts_set_voice(made, "Zoey") else { throw PhononProblem(made) }
  }

  private final class Sound {
    var samples: [Float] = []
    let began: () -> Void
    init(_ began: @escaping () -> Void) { self.began = began }
  }

  func say(_ line: Line, began: @escaping @Sendable () -> Void) async throws -> [Float] {
    let sound = Sound(began)
    var facts = PttsResult()
    ptts_set_seed(handle, 0)
    let isSaid = ptts_speak(
      handle, line.text,
      { samples, count, user in
        guard let samples, let user else { return false }
        let sound = Unmanaged<Sound>.fromOpaque(user).takeUnretainedValue()
        if sound.samples.isEmpty { sound.began() }
        sound.samples.append(contentsOf: UnsafeBufferPointer(start: samples, count: count))
        return true
      }, Unmanaged.passUnretained(sound).toOpaque(), &facts)
    guard isSaid else { throw PhononProblem(handle) }
    return sound.samples
  }

  func close() async {
    if let handle { ptts_free(handle) }
    handle = nil
  }
}

// MARK: - Kokoro as in Listen

final class KokoroInListen: Engine {
  private let file = home.appending(path: "kokoro.onnx")
  private var kokoro: OpaquePointer?

  func isDownloaded() -> Bool { files.fileExists(atPath: file.path) }

  func download(_ progress: @escaping @Sendable (Double) -> Void) async throws {
    try await fetch(
      "https://huggingface.co/csukuangfj/kokoro-int8-multi-lang-v1_0/resolve/57adb37fc0e8d4bd430cfc1b8f8c2294945b9af2/model.int8.onnx",
      sha256: "75635ea3b85a32d00094dcdd61a258aba87c160f7c264c304a7b3ae9d734195e", to: file, progress)
  }

  func open() async throws {
    var problem = [CChar](repeating: 0, count: 256)
    kokoro = kokoro_open(file.path, &problem)
    if kokoro == nil { throw Problem(String(cString: problem)) }
  }

  func say(_ line: Line, began: @escaping @Sendable () -> Void) async throws -> [Float] {
    var sound: [Float] = []
    for numbers in line.numbers {
      var problem = [CChar](repeating: 0, count: 256)
      var samples: UnsafeMutablePointer<Float>?
      var length = 0
      let framed = [0] + numbers + [0]
      guard kokoro_say(kokoro, framed, framed.count, Heart.style(for: numbers.count), &samples, &length, &problem) else {
        throw Problem(String(cString: problem))
      }
      if sound.isEmpty { began() }
      sound.append(contentsOf: UnsafeBufferPointer(start: samples, count: length))
      free(samples)
    }
    return sound
  }

  func close() async {
    kokoro_close(kokoro)
    kokoro = nil
  }
}

// MARK: - Kokoro through Core ML

final class KokoroCoreML: Engine {
  private static let longest = 128
  private let folder = home.appending(path: "kokoro-coreml")
  private let isWhole = home.appending(path: "kokoro-coreml.whole")
  private var kokoro: KokoroTTS?

  func isDownloaded() -> Bool { files.fileExists(atPath: isWhole.path) }

  func download(_ progress: @escaping @Sendable (Double) -> Void) async throws {
    _ = try await KokoroResourceProvider.huggingFace(cacheDirectory: folder)
    try Data().write(to: isWhole)
  }

  func open() async throws {
    // Its quickest way needs the graphics chip, which iOS keeps from an app in the background. So this
    // is the other way, on the Neural Engine, because Listen goes on while the phone is locked.
    setenv("KOKORO_HYBRID_GENERATOR", "0", 1)
    kokoro = try await KokoroTTS.load(resources: .huggingFace(cacheDirectory: folder))
  }

  func say(_ line: Line, began: @escaping @Sendable () -> Void) async throws -> [Float] {
    guard let kokoro else { throw Problem("The voice isn't open.") }
    var sound: [Float] = []
    for piece in line.pieces {
      let framed = [0] + piece.map(Int32.init) + [0]
      let rest = Self.longest - framed.count
      let input = KokoroPreparedInput(
        inputIds: framed + [Int32](repeating: 0, count: rest),
        attentionMask: [Int32](repeating: 1, count: framed.count) + [Int32](repeating: 0, count: rest),
        refS: Heart.style(for: piece.count), numTokens: framed.count)
      let audio = try await kokoro.synthesizePrepared([input])
      if sound.isEmpty { began() }
      sound += audio.samples
    }
    return sound
  }

  func close() async { kokoro = nil }
}

// MARK: - Qwen3

final class Qwen: Engine {
  private let folder = home.appending(path: "qwen")
  private let place = home.appending(path: "qwen.whole")
  private var qwen: TTSKit?

  private func settings(in models: URL? = nil) -> TTSKitConfig {
    TTSKitConfig(
      model: .qwen3TTS_0_6b, modelFolder: models, downloadBase: folder, verbose: false,
      downloadRevision: "065712357592bc0d194cf7cd91852c5cde3eb1b8", download: models == nil, load: false, seed: 0)
  }

  /// Where its files are inside `folder`. iOS moves an app's folder with an update, so only the end of it is kept.
  private var models: URL? {
    (try? String(contentsOf: place, encoding: .utf8)).map { folder.appending(path: $0) }
  }

  func isDownloaded() -> Bool { models.map { files.fileExists(atPath: $0.path) } ?? false }

  func download(_ progress: @escaping @Sendable (Double) -> Void) async throws {
    let models = try await TTSKit.download(config: settings()) { progress($0.fractionCompleted) }
    let base = folder.standardizedFileURL.path
    let path = models.standardizedFileURL.path
    guard path.hasPrefix(base) else { throw Problem("Its files are in a strange place: \(path)") }
    try String(path.dropFirst(base.count + 1)).write(to: place, atomically: true, encoding: .utf8)
  }

  func open() async throws {
    let made = try await TTSKit(settings(in: models))
    try await made.loadModels()
    qwen = made
  }

  private final class Start: @unchecked Sendable {
    private let lock = NSLock()
    private var isOver = false
    func once(_ work: () -> Void) {
      let isFirst = lock.withLock {
        defer { isOver = true }
        return !isOver
      }
      if isFirst { work() }
    }
  }

  func say(_ line: Line, began: @escaping @Sendable () -> Void) async throws -> [Float] {
    guard let qwen else { throw Problem("The voice isn't open.") }
    let start = Start()
    let result = try await qwen.generate(text: line.text, speaker: .ryan) { now in
      if !now.audio.isEmpty { start.once(began) }
      return true
    }
    guard result.sampleRate == 24_000 else { throw Problem("It talks at \(result.sampleRate) samples a second.") }
    return result.audio
  }

  func close() async {
    await qwen?.unloadModels()
    qwen = nil
  }
}
