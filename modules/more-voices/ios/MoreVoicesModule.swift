import ExpoModulesCore

/// Kokoro and Pocket, which run on Apple's Core ML. The app downloads and checks their files,
/// and asks for one thing at a time. The calls have a queue and the work has tasks of its own, because Expo
/// runs the calls of all modules one after another: these take seconds, and iOS's list of voices can take
/// minutes.
public final class MoreVoicesModule: Module {
  private let voices = Voices()
  private let calls = DispatchQueue(label: "more-voices.calls", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("MoreVoices")

    /// Their models need iOS 18.
    Function("isSupported") { () -> Bool in
      if #available(iOS 18.0, *) { return true }
      return false
    }

    /// Whether a voice with models the phone made for itself still has all of them.
    Function("isInstalled") { (folder: URL) -> Bool in CompiledModels.areWhole(in: folder) }

    /// Opens a voice once, right after its download. Then iOS makes the version for this phone, which
    /// takes the longest and is kept.
    AsyncFunction("prepare") { (engine: String, folder: URL, promise: Promise) in
      self.start(promise) {
        try await self.voices.prepare(engine, in: folder)
        return nil
      }
    }.runOnQueue(calls)

    /// The sound of a text: 24,000 numbers of 4 bytes a second. Null when it was stopped.
    AsyncFunction("speak") { (engine: String, folder: URL, speaker: String, text: String, promise: Promise) in
      let ending = self.voices.newEnding()
      self.start(promise) { try await self.voices.speak(Line(text: text, speaker: speaker), with: engine, in: folder, until: ending) }
    }.runOnQueue(calls)

    /// The same for a voice that gets numbers for the sounds, and a style for each piece of them. It also says how
    /// long each sound takes. See `Spoken`.
    AsyncFunction("speakSounds") { (engine: String, folder: URL, numbers: [[Int]], styles: [[Double]], promise: Promise) in
      let ending = self.voices.newEnding()
      let pieces = zip(numbers, styles).map { Line.Piece(numbers: $0.map(Int32.init), style: $1.map { Float($0) }) }
      self.start(promise) { try await self.voices.speak(Line(pieces: pieces), with: engine, in: folder, until: ending) }
    }.runOnQueue(calls)

    /// Ends what is being said now.
    Function("stop") { self.voices.stop() }

    /// Gives the memory back.
    AsyncFunction("rest") { (promise: Promise) in
      self.start(promise) {
        await self.voices.rest()
        return nil
      }
    }.runOnQueue(calls)

    OnDestroy {
      self.voices.stop()
      Task { await self.voices.rest() }
    }
  }

  /// Core ML puts what matters in the error under the error. Nothing in it comes from the journal.
  private static func reason(for error: Error) -> String {
    var reasons: [String] = []
    var next: NSError? = error as NSError
    while let one = next, reasons.count < 3 {
      reasons.append("\(one.localizedDescription) (\(one.domain) \(one.code))")
      next = one.userInfo[NSUnderlyingErrorKey] as? NSError
    }
    return reasons.joined(separator: " ").replacingOccurrences(of: NSHomeDirectory(), with: "")
  }

  private func start(_ promise: Promise, _ work: @escaping () async throws -> Data?) {
    Task.detached(priority: .userInitiated) {
      do {
        let sound = try await work()
        promise.resolve(sound.map { $0 as Any })
      } catch {
        promise.reject("ERR_VOICE", Self.reason(for: error))
      }
    }
  }
}
