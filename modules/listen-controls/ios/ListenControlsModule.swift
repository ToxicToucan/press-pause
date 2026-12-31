import AVFoundation
import ExpoModulesCore
import MediaPlayer

/// Puts Listen on the lock screen and passes on what the player taps there or on headphones.
/// It never gets the words or the game: the title is the same for everything.
public final class ListenControlsModule: Module {
  private var targets: [(command: MPRemoteCommand, target: Any)] = []
  private var observers: [NSObjectProtocol] = []
  /// iOS puts an app to sleep in the short gap between two sentences when nothing plays, so silence does.
  private var silence: AVAudioPlayer?

  public func definition() -> ModuleDefinition {
    Name("ListenControls")

    Events("onCommand")

    AsyncFunction("playing") { (title: String) throws in
      let session = AVAudioSession.sharedInstance()
      // Someone who taps Listen wants to hear it, so this also plays in silent mode, like an audiobook.
      try session.setCategory(.playback, mode: .spokenAudio)
      try session.setActive(true)
      if self.silence == nil {
        self.silence = try AVAudioPlayer(data: Self.oneQuietSecond)
        self.silence?.numberOfLoops = -1
      }
      self.silence?.play()
      self.listen()
      self.show(title, rate: 1)
    }.runOnQueue(.main)

    AsyncFunction("paused") { (title: String) in
      guard self.silence != nil else { return }
      self.silence?.pause()
      self.show(title, rate: 0)
    }.runOnQueue(.main)

    AsyncFunction("stopped") {
      self.end()
    }.runOnQueue(.main)

    OnDestroy {
      DispatchQueue.main.async { self.end() }
    }
  }

  /// The title and the play button on the lock screen.
  private func show(_ title: String, rate: Double) {
    let info = Bundle.main.infoDictionary
    MPNowPlayingInfoCenter.default().nowPlayingInfo = [
      MPMediaItemPropertyTitle: title,
      MPMediaItemPropertyArtist: (info?["CFBundleDisplayName"] ?? info?["CFBundleName"]) as? String ?? "",
      MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue,
      MPNowPlayingInfoPropertyPlaybackRate: rate,
    ]
    MPNowPlayingInfoCenter.default().playbackState = rate > 0 ? .playing : .paused
  }

  /// Asks iOS for the buttons of the lock screen and of headphones, and passes each tap on to the app.
  private func listen() {
    guard targets.isEmpty else { return }
    let center = MPRemoteCommandCenter.shared()
    let commands: [(MPRemoteCommand, String)] = [
      (center.playCommand, "play"),
      (center.pauseCommand, "pause"),
      (center.togglePlayPauseCommand, "toggle"),
      (center.stopCommand, "pause"),
      (center.skipForwardCommand, "forward"),
      (center.skipBackwardCommand, "back"),
    ]
    // iOS draws the number in the arrows. The same as skipSeconds in src/domain/listen/skip.ts.
    center.skipForwardCommand.preferredIntervals = [5]
    center.skipBackwardCommand.preferredIntervals = [5]
    // With these on, iOS can show them in place of the arrows.
    center.nextTrackCommand.isEnabled = false
    center.previousTrackCommand.isEnabled = false
    targets = commands.map { command, name in
      command.isEnabled = true
      return (command, command.addTarget { [weak self] _ in
        self?.send(name)
        return .success
      })
    }

    let notes = NotificationCenter.default
    observers = [
      notes.addObserver(
        forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
      ) { [weak self] note in
        // A call or Siri. It stays paused afterwards, so nothing starts talking by surprise.
        let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        if type == AVAudioSession.InterruptionType.began.rawValue { self?.send("pause") }
      },
      notes.addObserver(
        forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main
      ) { [weak self] note in
        // Headphones that are taken off must not hand over to the speaker.
        let reason = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
        if reason == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue { self?.send("pause") }
      },
    ]
  }

  private func send(_ command: String) {
    sendEvent("onCommand", ["command": command])
  }

  /// Gives everything back, so other apps can play again.
  private func end() {
    guard silence != nil else { return }
    silence?.stop()
    silence = nil
    targets.forEach { $0.command.removeTarget($0.target) }
    targets = []
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers = []
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    MPNowPlayingInfoCenter.default().playbackState = .stopped
    // Lets music that was playing go on.
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  /// A WAV file: 8,000 samples of 16 bits, all zero.
  private static let oneQuietSecond: Data = {
    func bytes<T: FixedWidthInteger>(_ value: T) -> Data { withUnsafeBytes(of: value.littleEndian) { Data($0) } }
    let size: UInt32 = 16_000
    var data = Data("RIFF".utf8)
    data += bytes(36 + size) + Data("WAVEfmt ".utf8) + bytes(UInt32(16)) + bytes(UInt16(1)) + bytes(UInt16(1))
    data += bytes(UInt32(8_000)) + bytes(size) + bytes(UInt16(2)) + bytes(UInt16(16))
    data += Data("data".utf8) + bytes(size) + Data(count: Int(size))
    return data
  }()
}
