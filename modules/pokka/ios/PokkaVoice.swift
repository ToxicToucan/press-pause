import Foundation

struct PokkaProblem: LocalizedError {
  let errorDescription: String?
}

/// The voice in memory. Its library takes one call at a time, so everything that uses it goes through one queue.
final class PokkaVoice {
  private let queue = DispatchQueue(label: "pokka", qos: .userInitiated)
  private var opened: (folder: URL, pokka: OpaquePointer)?
  private let lock = NSLock()
  private var telling: [Int: Telling] = [:]

  func open(_ folder: URL, then done: @escaping (Error?) -> Void) {
    queue.async {
      do {
        _ = try self.pokka(for: folder)
        done(nil)
      } catch {
        done(error)
      }
    }
  }

  func start(_ id: Int, _ text: String, by speaker: String, from folder: URL, temperature: Double, finish: [Double]) {
    let one = Telling()
    lock.withLock { telling[id] = one }
    queue.async {
      guard !one.isStopped else { return }
      do {
        let pokka = try self.pokka(for: folder)
        var problem = [CChar](repeating: 0, count: 256)
        // Nothing for a voice that asks for nothing.
        let asked = finish.count == 8
          ? [PokkaFinish(
            low_cut: finish[0], low_cut_order: finish[1], low_shelf: finish[2], low_shelf_gain: finish[3],
            comma_least: finish[4], comma_most: finish[5], stop_least: finish[6], stop_most: finish[7])]
          : []
        let isSaid = asked.withUnsafeBufferPointer { asked in
          pokka_say(
            pokka, speaker, text, Float(temperature), asked.isEmpty ? nil : asked.baseAddress,
            { samples, count, user in
              guard let samples, let user else { return false }
              let one = Unmanaged<Telling>.fromOpaque(user).takeUnretainedValue()
              if count > 0 { one.add(sound: UnsafeBufferPointer(start: samples, count: count)) }
              return !one.isStopped
            },
            { words, count, _, _, user in
              guard let words, let user, count > 0 else { return }
              Unmanaged<Telling>.fromOpaque(user).takeUnretainedValue()
                .add(words: UnsafeBufferPointer(start: words, count: count))
            },
            Unmanaged.passUnretained(one).toOpaque(), &problem)
        }
        one.end(isSaid ? nil : PokkaProblem(errorDescription: String(cString: problem)))
      } catch {
        one.end(error)
      }
    }
  }

  /// What was made since the last time. It waits when there is nothing yet.
  func next(_ id: Int, then give: @escaping (Result<Data, Error>) -> Void) {
    guard let one = lock.withLock({ telling[id] }) else {
      return give(.failure(PokkaProblem(errorDescription: "That line was stopped.")))
    }
    one.next(then: give)
  }

  func stop(_ id: Int) {
    lock.withLock { telling.removeValue(forKey: id) }?.stop()
  }

  func rest(then done: @escaping () -> Void) {
    queue.async {
      self.close()
      done()
    }
  }

  private func pokka(for folder: URL) throws -> OpaquePointer {
    if let opened, opened.folder == folder { return opened.pokka }
    close()
    var problem = [CChar](repeating: 0, count: 256)
    guard let pokka = pokka_open(folder.path, &problem) else {
      throw PokkaProblem(errorDescription: String(cString: problem))
    }
    opened = (folder, pokka)
    return pokka
  }

  private func close() {
    if let opened { pokka_close(opened.pokka) }
    opened = nil
  }
}

/// One text while it is said. The voice fills it on one thread, and the app empties it from another. The parts
/// are written as src/domain/listen/pokka-pieces.ts reads them: a letter, a length in 4 bytes, and what it is.
private final class Telling {
  private let lock = NSLock()
  private var ready = Data()
  private var isEnded = false
  private var problem: Error?
  private var waiting: ((Result<Data, Error>) -> Void)?
  private var isAsked = false

  var isStopped: Bool { lock.withLock { isAsked } }

  func add(sound: UnsafeBufferPointer<Float>) {
    let samples = sound.map { Int16(max(-1, min(1, $0)) * 32_767).littleEndian }
    add("S", samples.withUnsafeBytes { Data($0) })
  }

  func add(words: UnsafeBufferPointer<PokkaWord>) {
    let times = words.map { [Double($0.from), Double($0.to), $0.start, $0.end] }
    if let body = try? JSONSerialization.data(withJSONObject: times) { add("W", body) }
  }

  func end(_ problem: Error?) {
    // The mark of the end goes in first, or the app could ask in between and hear that nothing is left.
    if problem == nil { add("E", Data()) }
    lock.withLock {
      self.problem = self.problem ?? problem
      isEnded = true
    }
    hand()
  }

  func next(then give: @escaping (Result<Data, Error>) -> Void) {
    lock.withLock { waiting = give }
    hand()
  }

  func stop() {
    lock.withLock {
      isAsked = true
      isEnded = true
      problem = problem ?? PokkaProblem(errorDescription: "That line was stopped.")
      ready = Data()
    }
    hand()
  }

  private func add(_ kind: Character, _ body: Data) {
    var size = UInt32(body.count).littleEndian
    lock.withLock {
      ready.append(kind.asciiValue!)
      withUnsafeBytes(of: &size) { ready.append(contentsOf: $0) }
      ready.append(body)
    }
    hand()
  }

  /// Gives what is there to who waits for it.
  private func hand() {
    var answer: (() -> Void)?
    lock.withLock {
      guard let give = waiting else { return }
      if !ready.isEmpty {
        let part = ready
        ready = Data()
        answer = { give(.success(part)) }
      } else if isEnded {
        let problem = self.problem ?? PokkaProblem(errorDescription: "Nothing is left of that line.")
        answer = { give(.failure(problem)) }
      }
      if answer != nil { waiting = nil }
    }
    answer?()
  }
}
