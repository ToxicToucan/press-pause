import ExpoModulesCore

/// The Phonon voice. All of its work is on a queue of its own, because Expo runs the calls of all
/// modules one after another, and these take seconds.
public final class PhononModule: Module {
  private let voice = PhononVoice()

  public func definition() -> ModuleDefinition {
    Name("Phonon")

    /// Its models need iOS 18.
    Function("isSupported") { () -> Bool in
      if #available(iOS 18.0, *) { return true }
      return false
    }

    /// Whether everything that was unpacked is still there. iOS may empty the cache folder.
    Function("isInstalled") { (folder: URL) -> Bool in
      PhononFiles.areWhole(in: folder)
    }

    /// Unpacks the download into `folder` and gets it ready for this phone, once. Deletes the download.
    AsyncFunction("install") { (download: URL, folder: URL, speakers: [String], promise: Promise) in
      self.voice.install(download, in: folder, speakers: speakers) { result in
        switch result {
        case .success: promise.resolve()
        case .failure(let error): promise.fail(error)
        }
      }
    }

    /// The sound of a text: 24,000 numbers of 4 bytes a second. Null when it was stopped.
    AsyncFunction("speak") { (folder: URL, speaker: String, text: String, promise: Promise) in
      self.voice.speak(text, by: speaker, from: folder) { result in
        switch result {
        case .success(let sound): promise.resolve(sound.map { $0 as Any })
        case .failure(let error): promise.fail(error)
        }
      }
    }

    /// Ends what is being said now.
    Function("stop") { self.voice.stop() }

    /// Gives the memory back.
    AsyncFunction("rest") { (promise: Promise) in
      self.voice.rest { promise.resolve() }
    }

    OnDestroy { self.voice.rest {} }
  }
}

extension Promise {
  fileprivate func fail(_ error: Error) { reject("ERR_PHONON", error.localizedDescription) }
}
