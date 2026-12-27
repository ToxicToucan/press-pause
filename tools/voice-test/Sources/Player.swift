import AVFoundation

/// Plays one line after another, also with the phone locked, and counts the time it had nothing to play.
final class Player {
  private let engine = AVAudioEngine()
  private let node = AVAudioPlayerNode()
  private let format = AVAudioFormat(standardFormatWithSampleRate: 24_000, channels: 1)!
  private let file: AVAudioFile
  private var endsAt: ContinuousClock.Instant?
  private(set) var gaps = 0
  private(set) var silence = 0.0

  /// Everything played is also kept in `place`, to listen for skipped words later.
  init(keepingIn place: URL) throws {
    try? FileManager.default.removeItem(at: place)
    file = try AVAudioFile(
      forWriting: place,
      settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 24_000, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 48_000])
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.playback, mode: .spokenAudio)
    try session.setActive(true)
    engine.attach(node)
    engine.connect(node, to: engine.mainMixerNode, format: format)
    try engine.start()
    node.play()
  }

  /// Seconds of sound still waiting.
  var ahead: Double { endsAt.map { max(0, (ContinuousClock.now.duration(to: $0)).seconds) } ?? 0 }

  func add(_ samples: [Float]) throws {
    guard !samples.isEmpty, let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count))
    else { throw Problem("The voice said nothing.") }
    buffer.frameLength = buffer.frameCapacity
    samples.withUnsafeBufferPointer { buffer.floatChannelData![0].update(from: $0.baseAddress!, count: $0.count) }
    try file.write(from: buffer)
    let now = ContinuousClock.now
    let length = Duration.seconds(Double(samples.count) / 24_000)
    if let endsAt, endsAt < now {
      gaps += 1
      silence += endsAt.duration(to: now).seconds
    }
    endsAt = max(endsAt ?? now, now) + length
    // A phone call or an alarm stops the engine.
    if !engine.isRunning {
      try engine.start()
      node.play()
    }
    node.scheduleBuffer(buffer)
  }

  func stop() {
    node.stop()
    engine.stop()
    try? AVAudioSession.sharedInstance().setActive(false)
  }
}

extension Duration {
  var seconds: Double { Double(components.seconds) + Double(components.attoseconds) / 1e18 }
}
