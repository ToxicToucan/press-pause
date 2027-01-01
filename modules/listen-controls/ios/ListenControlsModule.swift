import AVFoundation
import ExpoModulesCore
import MediaPlayer

/// Puts Listen on the lock screen and passes on what the player taps there or on headphones.
/// It never gets the words or the game: the title is the same for everything.
public final class ListenControlsModule: Module {
  /// Starting and stopping the phone's sound can take iOS a while, and the screen must not stand still for it.
  /// So that happens in this line, one after another. Only what is in it may touch `silence`.
  private let sound = DispatchQueue(label: "listen-controls.sound", qos: .userInitiated)
  /// What the lock screen shows belongs to the main queue, and so does everything here but `silence`.
  private var targets: [(command: MPRemoteCommand, target: Any)] = []
  private var observers: [NSObjectProtocol] = []
  /// iOS puts an app to sleep in the short gap between two sentences when nothing plays, so silence does.
  private var silence: AVAudioPlayer?
  private var title = ""
  private var skipSeconds = 5

  public func definition() -> ModuleDefinition {
    Name("ListenControls")

    Events("onCommand")

    /// `done` and `all` are seconds at normal speed.
    AsyncFunction("playing") { (title: String, done: Double, all: Double, speed: Double) throws in
      let session = AVAudioSession.sharedInstance()
      // Someone who taps Listen wants to hear it, so this also plays in silent mode, like an audiobook.
      try session.setCategory(.playback, mode: .spokenAudio)
      try session.setActive(true)
      if self.silence == nil {
        self.silence = try AVAudioPlayer(data: Self.oneQuietSecond)
        self.silence?.numberOfLoops = -1
      }
      self.silence?.play()
      DispatchQueue.main.async {
        self.listen()
        self.title = title
        self.show(done: done, all: all, speed: speed, isPlaying: true)
      }
    }.runOnQueue(sound)

    /// It is at another place now, or as fast as it wasn't before.
    AsyncFunction("moved") { (done: Double, all: Double, speed: Double) in
      guard self.silence != nil else { return }
      DispatchQueue.main.async { self.show(done: done, all: all, speed: speed, isPlaying: true) }
    }.runOnQueue(sound)

    AsyncFunction("paused") { (title: String, done: Double, all: Double) in
      guard self.silence != nil else { return }
      self.silence?.pause()
      DispatchQueue.main.async {
        self.title = title
        self.show(done: done, all: all, speed: 1, isPlaying: false)
      }
    }.runOnQueue(sound)

    /// How far one tap on the arrows goes.
    AsyncFunction("setSkip") { (seconds: Int) in
      self.skipSeconds = seconds
      self.showSkip()
    }.runOnQueue(.main)

    AsyncFunction("stopped") {
      self.end()
    }.runOnQueue(sound)

    OnDestroy {
      self.sound.async { self.end() }
    }
  }

  /// The title, the time and the play button on the lock screen. How long it all takes is a guess at first, and
  /// a sentence is no place to be dragged to, so the bar only shows how far it is.
  private func show(done: Double, all: Double, speed: Double, isPlaying: Bool) {
    let info = Bundle.main.infoDictionary
    MPNowPlayingInfoCenter.default().nowPlayingInfo = [
      MPMediaItemPropertyTitle: title,
      MPMediaItemPropertyArtist: (info?["CFBundleDisplayName"] ?? info?["CFBundleName"]) as? String ?? "",
      MPNowPlayingInfoPropertyMediaType: MPNowPlayingInfoMediaType.audio.rawValue,
      MPMediaItemPropertyPlaybackDuration: all,
      MPNowPlayingInfoPropertyElapsedPlaybackTime: min(done, all),
      MPNowPlayingInfoPropertyDefaultPlaybackRate: 1.0,
      MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? speed : 0.0,
    ]
    MPNowPlayingInfoCenter.default().playbackState = isPlaying ? .playing : .paused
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
    showSkip()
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

  /// iOS draws the number in the arrows.
  private func showSkip() {
    let center = MPRemoteCommandCenter.shared()
    center.skipForwardCommand.preferredIntervals = [NSNumber(value: skipSeconds)]
    center.skipBackwardCommand.preferredIntervals = [NSNumber(value: skipSeconds)]
  }

  private func send(_ command: String) {
    sendEvent("onCommand", ["command": command])
  }

  /// Gives everything back, so other apps can play again. Runs in `sound`.
  private func end() {
    guard silence != nil else { return }
    silence?.stop()
    silence = nil
    DispatchQueue.main.async { self.clearLockScreen() }
    // Lets music that was playing go on.
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func clearLockScreen() {
    targets.forEach { $0.command.removeTarget($0.target) }
    targets = []
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers = []
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    MPNowPlayingInfoCenter.default().playbackState = .stopped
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
