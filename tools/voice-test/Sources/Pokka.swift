import Foundation

/// Pokka Mini, on the processor alone. One download has all its speakers. The library is in the folder pokka.
final class PokkaMini: Engine {
  private static let address =
    "https://huggingface.co/bgub/pokka/resolve/1d01f1defb43f71f35869675f0dd00be3a366ed1/pokka-mini-q8/"
  /// Only what English needs. The big one comes first, so the progress is close to right.
  private static let parts: [(path: String, sha256: String)] = [
    ("model.safetensors", "67bc4bab4f51d418e4252bb4cdacfe4f68e52df6de38977519cc12731d7d869c"),
    ("config.json", "315296e750449ce832c087687698a7d61ffd7b29407d9e45d9b91c1812931cdf"),
    ("tokenizer-v5.json", "631b948cc618319785a833f1d210b2d4c4278e7a2690cc0d559578e771036b46"),
    ("frontend-pin.json", "a3079a793bba5eaf3c02d3e2b0283503d0d7a0dc83861bd37286e7e7d1cd40b1"),
    ("assets/en_gb.json.gz", "d428710d59953a0025471750112ba8c60f2e9c355d6127cc3341d49097242a55"),
    ("assets/en_us.json.gz", "321b89f9cb51f374bee52c06d29a12af8bace6319266568d37c61185163f99b0"),
    ("assets/en_pos.bin.gz", "bc01b62dbef62ebc5620f0b43671598dd4b2543bba663fc7e4ff4c46a21f5327"),
    ("voices/voices.json", "59790571d77d2a0755769f8ffa9c86dd56fbc0e2f5da89b153944ced31081058"),
    ("voices/presets/en-gb-m2.safetensors", "151a3a720d9350896836b28ef1ecafd3e61956b8bc072d43d31fbe1b6c9925b1"),
    ("voices/presets/en-gb-f.safetensors", "a751f195ef83bce4785d766a00def0a60134a8dc4699115de21ad01098ae3497"),
    ("voices/presets/en-us-m.safetensors", "c6087d75fbc9541d9a7697be533c83bc1f32cb2960104d879ecab9a6cdc207f5"),
    ("voices/presets/en-us-f.safetensors", "be449ded6dae9556589dde9accdc56328596982e68df619246ee73a526fd2989"),
  ]

  private let speaker: String
  private let folder = home.appending(path: "pokka-mini")
  private let isWhole = home.appending(path: "pokka-mini.whole")
  private var pokka: OpaquePointer?

  init(speaker: String) { self.speaker = speaker }

  func isDownloaded() -> Bool { FileManager.default.fileExists(atPath: isWhole.path) }

  func download(_ progress: @escaping @Sendable (Double) -> Void) async throws {
    for (index, part) in Self.parts.enumerated() {
      let place = folder.appending(path: part.path)
      try FileManager.default.createDirectory(at: place.deletingLastPathComponent(), withIntermediateDirectories: true)
      try await fetch(Self.address + part.path, sha256: part.sha256, to: place) { done in
        if index == 0 { progress(done * 0.96) }
      }
    }
    try Data().write(to: isWhole)
  }

  func open() async throws {
    var problem = [CChar](repeating: 0, count: 256)
    pokka = pokka_open(folder.path, &problem)
    if pokka == nil { throw Problem(String(cString: problem)) }
  }

  private final class Sound {
    var samples: [Float] = []
    var words = 0
    var end = 0.0
    let began: () -> Void
    init(_ began: @escaping () -> Void) { self.began = began }
  }

  func say(_ line: Line, began: @escaping @Sendable () -> Void) async throws -> [Float] {
    let sound = Sound(began)
    var problem = [CChar](repeating: 0, count: 256)
    let isSaid = pokka_say(
      pokka, speaker, line.text,
      { samples, count, user in
        guard let samples, let user else { return false }
        let sound = Unmanaged<Sound>.fromOpaque(user).takeUnretainedValue()
        if sound.samples.isEmpty { sound.began() }
        sound.samples.append(contentsOf: UnsafeBufferPointer(start: samples, count: count))
        return true
      },
      { words, count, _, isExact, user in
        guard let words, let user, isExact, count > 0 else { return }
        let sound = Unmanaged<Sound>.fromOpaque(user).takeUnretainedValue()
        sound.words += count
        sound.end = words[count - 1].end
      }, Unmanaged.passUnretained(sound).toOpaque(), &problem)
    guard isSaid else { throw Problem(String(cString: problem)) }
    // The light in Alter Vox needs a time for every word, so a line without them is a failure here.
    let written = line.text.split(whereSeparator: \.isWhitespace).filter { $0.contains(where: \.isLetter) }.count
    let seconds = Double(sound.samples.count) / 24_000
    guard sound.words >= written * 9 / 10, sound.end <= seconds + 0.1 else {
      throw Problem("Only \(sound.words) of about \(written) words have a time, the last at \(sound.end) of \(seconds) s.")
    }
    return sound.samples
  }

  func close() async {
    pokka_close(pokka)
    pokka = nil
  }
}
