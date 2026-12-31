import Foundation
import PhononCore

struct PhononProblem: LocalizedError {
  let errorDescription: String?

  init(_ words: String) { errorDescription = words }

  /// What the library says went wrong last.
  init(_ handle: OpaquePointer?) {
    errorDescription = ptts_last_error(handle).map { String(cString: $0) } ?? "Phonon gave no reason."
  }
}

/// The voice in memory. Its library takes one call at a time, so everything goes through one queue.
final class PhononVoice {
  private let queue = DispatchQueue(label: "phonon", qos: .userInitiated)
  private var loaded: (folder: URL, handle: OpaquePointer)?
  private var speaker: String?
  private let ending = Ending()

  /// Unpacks a download and tries it. Only then does it count as installed.
  func install(_ download: URL, in folder: URL, speakers: [String], then done: @escaping (Result<Void, Error>) -> Void) {
    queue.async {
      self.close()
      done(Result {
        do {
          try PhononFiles.unpack(download, into: folder, speakers: speakers)
          // Opening it once makes the version for this phone, which takes the longest.
          _ = try self.handle(for: folder)
          self.close()
          try PhononFiles.finish(folder)
        } catch {
          self.close()
          try? FileManager.default.removeItem(at: folder)
          throw error
        }
      })
    }
  }

  /// Makes the sound of a text, away from the rest of the app.
  func speak(_ text: String, by name: String, from folder: URL, then done: @escaping (Result<Data?, Error>) -> Void) {
    ending.isAsked = false
    queue.async {
      done(Result {
        let handle = try self.handle(for: folder)
        if self.speaker != name {
          guard ptts_set_voice(handle, name) else { throw PhononProblem(handle) }
          self.speaker = name
        }
        // The same words then always sound the same.
        ptts_set_seed(handle, 0)
        let sound = Sound(ending: self.ending)
        var facts = PttsResult()
        let isSaid = ptts_speak(
          handle, text,
          { samples, count, user in
            guard let samples, let user else { return false }
            let sound = Unmanaged<Sound>.fromOpaque(user).takeUnretainedValue()
            sound.data.append(UnsafeBufferPointer(start: samples, count: count))
            return !sound.ending.isAsked
          },
          Unmanaged.passUnretained(sound).toOpaque(), &facts)
        guard isSaid else { throw PhononProblem(handle) }
        return self.ending.isAsked ? nil : sound.data
      })
    }
  }

  func stop() { ending.isAsked = true }

  /// Gives the memory back.
  func rest(then done: @escaping () -> Void) {
    queue.async {
      self.close()
      done()
    }
  }

  private func handle(for folder: URL) throws -> OpaquePointer {
    if let loaded, loaded.folder == folder { return loaded.handle }
    close()
    // The processor and not the Neural Engine: it is quick enough by the makers' numbers, and it is
    // sure to be there while the phone is locked.
    guard let handle = ptts_new(folder.path, UInt32(PTTS_UNIT_CPU), "en") else { throw PhononProblem(nil) }
    loaded = (folder, handle)
    return handle
  }

  private func close() {
    if let loaded { ptts_free(loaded.handle) }
    loaded = nil
    speaker = nil
  }
}

/// Asked for on one thread and looked at on another.
private final class Ending {
  private let lock = NSLock()
  private var asked = false
  var isAsked: Bool {
    get { lock.withLock { asked } }
    set { lock.withLock { asked = newValue } }
  }
}

private final class Sound {
  var data = Data()
  let ending: Ending
  init(ending: Ending) { self.ending = ending }
}
