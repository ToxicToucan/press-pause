import Foundation

struct VoiceProblem: LocalizedError {
  let errorDescription: String?
  init(_ words: String) { errorDescription = words }
}

/// Asked for on one thread and looked at on another.
final class Ending: @unchecked Sendable {
  private let lock = NSLock()
  private var asked = false
  var isAsked: Bool { lock.withLock { asked } }
  func ask() { lock.withLock { asked = true } }
}

/// What to say. A voice that reads by itself gets the text and the speaker's name. Kokoro gets pieces: numbers
/// for the sounds, and the speaker's style for a piece of that length.
struct Line {
  struct Piece {
    let numbers: [Int32]
    let style: [Float]
  }
  var text = ""
  var speaker = ""
  var pieces: [Piece] = []
}

/// What a voice made of a line. `timing` is only there for one that knows how long each of its sounds takes. For
/// each piece it has the sample where the piece starts, how many numbers follow, and those: the time each sound
/// takes, with one more at both ends, in steps of 600 samples.
struct Spoken {
  var samples: [Float] = []
  var timing: [Int32]?

  /// As `speakSounds` in src/state/listen/kokoro-and-pocket.ts reads it: how many numbers the timing has, the
  /// timing, and then the sound. All of them have 4 bytes.
  var data: Data {
    var all = Data()
    if let timing {
      [Int32(timing.count)].withUnsafeBytes { all.append(contentsOf: $0) }
      timing.withUnsafeBytes { all.append(contentsOf: $0) }
    }
    samples.withUnsafeBytes { all.append(contentsOf: $0) }
    return all
  }
}

/// A voice that is open. Its sound has 24,000 samples a second.
protocol OpenVoice: AnyObject {
  /// Makes the version for this phone, with as little memory as it can.
  static func prepare(_ folder: URL) async throws
  init(_ folder: URL) async throws
  func say(_ line: Line, until ending: Ending) async throws -> Spoken
  func close() async
}

/// Keeps one voice open at a time, because each takes a lot of memory.
final class Voices: @unchecked Sendable {
  private let lock = NSLock()
  private var ending = Ending()
  private let room = Room()

  func newEnding() -> Ending {
    lock.withLock {
      ending = Ending()
      return ending
    }
  }

  func stop() { lock.withLock { ending.ask() } }

  func prepare(_ engine: String, in folder: URL) async throws {
    try await room.use {
      await room.close()
      try await kind(of: engine).prepare(folder)
    }
  }

  func speak(_ line: Line, with engine: String, in folder: URL, until ending: Ending) async throws -> Data? {
    try await room.use {
      let voice = try await room.voice(kind(of: engine), in: folder)
      if ending.isAsked { return nil }
      let sound = try await voice.say(line, until: ending)
      return ending.isAsked ? nil : sound.data
    }
  }

  func rest() async {
    await room.use { await room.close() }
  }

  private func kind(of engine: String) throws -> any OpenVoice.Type {
    guard #available(iOS 18.0, *) else { throw VoiceProblem("This voice needs iOS 18.") }
    switch engine {
    case "kokoro": return Kokoro.self
    case "pocket": return Pocket.self
    default: throw VoiceProblem("There is no voice called \(engine).")
    }
  }
}

/// Lets one piece of work in after another. An actor alone would let the next one in at every wait.
private actor Room {
  private var open: (folder: URL, voice: any OpenVoice)?
  private var isBusy = false
  private var waiting: [CheckedContinuation<Void, Never>] = []

  nonisolated func use<T>(_ work: () async throws -> T) async rethrows -> T {
    await enter()
    do {
      let result = try await work()
      await leave()
      return result
    } catch {
      await leave()
      throw error
    }
  }

  private func enter() async {
    if isBusy { await withCheckedContinuation { waiting.append($0) } }
    isBusy = true
  }

  private func leave() {
    if waiting.isEmpty { isBusy = false } else { waiting.removeFirst().resume() }
  }

  func voice(_ kind: any OpenVoice.Type, in folder: URL) async throws -> any OpenVoice {
    if let open, open.folder == folder { return open.voice }
    await close()
    let voice = try await kind.init(folder)
    open = (folder, voice)
    return voice
  }

  func close() async {
    let old = open
    open = nil
    await old?.voice.close()
  }
}
