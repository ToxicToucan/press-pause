import ExpoModulesCore

/// The Pokka voice. The app asks for the next part of the sound again and again until the end, so nothing gets
/// lost or out of order on the way.
public final class PokkaModule: Module {
  private let voice = PokkaVoice()
  private let calls = DispatchQueue(label: "pokka.calls", qos: .userInitiated)

  public func definition() -> ModuleDefinition {
    Name("Pokka")

    /// Its library is made for iOS 18.
    Function("isSupported") { () -> Bool in
      if #available(iOS 18.0, *) { return true }
      return false
    }

    AsyncFunction("prepare") { (folder: URL, promise: Promise) in
      self.voice.open(folder) { problem in
        if let problem { promise.reject("ERR_POKKA", problem.localizedDescription) } else { promise.resolve() }
      }
    }.runOnQueue(calls)

    Function("start") { (id: Int, folder: URL, speaker: String, text: String, temperature: Double, finish: [Double]) in
      self.voice.start(id, text, by: speaker, from: folder, temperature: temperature, finish: finish)
    }

    AsyncFunction("next") { (id: Int, promise: Promise) in
      self.voice.next(id) { result in
        switch result {
        case .success(let part): promise.resolve(part)
        case .failure(let error): promise.reject("ERR_POKKA", error.localizedDescription)
        }
      }
    }.runOnQueue(calls)

    Function("stop") { (id: Int) in self.voice.stop(id) }

    /// Gives the memory back.
    AsyncFunction("rest") { (promise: Promise) in
      self.voice.rest { promise.resolve() }
    }.runOnQueue(calls)

    OnDestroy { self.voice.rest {} }
  }
}
