import SwiftUI
import UIKit

/// What the phone says about itself, looked at once a second during a test.
struct Phone {
  static func megabytes() -> Double {
    var facts = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
    let answer = withUnsafeMutablePointer(to: &facts) {
      $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
        task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
      }
    }
    return answer == KERN_SUCCESS ? Double(facts.phys_footprint) / 1_048_576 : 0
  }

  static func work() -> (seconds: Double, joules: Double)? {
    var seconds = 0.0
    var joules = 0.0
    return work_so_far(&seconds, &joules) ? (seconds, joules) : nil
  }

  static func name(of heat: ProcessInfo.ThermalState) -> String {
    switch heat {
    case .nominal: "nominal"
    case .fair: "fair"
    case .serious: "serious"
    case .critical: "critical"
    @unknown default: "unknown"
    }
  }

  static var model: String {
    var facts = utsname()
    uname(&facts)
    return withUnsafeBytes(of: &facts.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
  }
}

@MainActor
final class Tester: ObservableObject {
  @Published private(set) var isBusy = false
  @Published private(set) var status = ""
  @Published private(set) var downloaded: Set<Voice> = []
  @Published private(set) var results: String
  @Published private(set) var sounds: [URL] = []

  private let folder = URL.documentsDirectory
  private var resultsFile: URL { folder.appending(path: "results.txt") }
  /// Names what is being done, so a start after iOS closed the app can say so.
  private var markerFile: URL { URL.applicationSupportDirectory.appending(path: "running.txt") }
  private var work: Task<Void, Never>?

  init() {
    results = (try? String(contentsOf: URL.documentsDirectory.appending(path: "results.txt"), encoding: .utf8)) ?? ""
    if let marker = try? String(contentsOf: markerFile, encoding: .utf8) {
      note("STOPPED: the app was closed during this. \(marker)\n")
      try? FileManager.default.removeItem(at: markerFile)
    }
    look()
  }

  private func look() {
    downloaded = Set(Voice.allCases.filter { $0.make().isDownloaded() })
    let all = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    sounds = all.filter { $0.pathExtension == "m4a" }.sorted { $0.path < $1.path }
  }

  private func note(_ words: String) {
    results += words + "\n"
    try? results.write(to: resultsFile, atomically: true, encoding: .utf8)
  }

  private func mark(_ words: String) {
    status = words
    let memory = Int(Phone.megabytes())
    try? "\(words) It used \(memory) MB.".write(to: markerFile, atomically: true, encoding: .utf8)
  }

  func clear() {
    results = ""
    try? FileManager.default.removeItem(at: resultsFile)
    for sound in sounds { try? FileManager.default.removeItem(at: sound) }
    look()
  }

  func stop() { work?.cancel() }

  /// Nothing is heard or measured on the main thread, only shown there.
  private func start(_ job: @escaping () async throws -> Void) {
    guard !isBusy else { return }
    isBusy = true
    UIApplication.shared.isIdleTimerDisabled = true
    work = Task {
      do {
        try await job()
        status = ""
      } catch is CancellationError {
        status = "Stopped."
      } catch {
        status = error.localizedDescription
        note("PROBLEM: \(error.localizedDescription)\n\(error)\n")
      }
      try? FileManager.default.removeItem(at: markerFile)
      UIApplication.shared.isIdleTimerDisabled = false
      look()
      isBusy = false
    }
  }

  func download(_ voice: Voice) {
    start { [self] in try await fetch(voice) }
  }

  private func fetch(_ voice: Voice) async throws {
    status = "Downloading \(voice.name)…"
    try await voice.make().download { part in
      Task { @MainActor in if self.isBusy { self.status = "Downloading \(voice.name), \(Int(part * 100))%" } }
    }
  }

  func test(_ voice: Voice, minutes: Double, battery: String) {
    start { [self] in try await measure(voice, minutes: minutes, battery: battery) }
  }

  /// For the check on GitHub, which can't tap.
  func testByItself(_ names: [String], minutes: Double) {
    start { [self] in
      for voice in names.compactMap(Voice.init) {
        do {
          if !voice.make().isDownloaded() { try await fetch(voice) }
          try await measure(voice, minutes: minutes, battery: "")
        } catch {
          note("PROBLEM with \(voice.name): \(error.localizedDescription)\n\(error)\n")
        }
      }
      note("ALL DONE")
    }
  }

  /// One line, off the main thread, with how long it took until the first sound and until the end.
  private nonisolated func say(_ line: Line, with engine: Engine) async throws -> (samples: [Float], first: Double, whole: Double) {
    let begun = ContinuousClock.now
    let first = FirstMoment()
    let samples = try await engine.say(line) { first.note(begun.duration(to: .now).seconds) }
    let whole = begun.duration(to: .now).seconds
    return (samples, first.seconds ?? whole, whole)
  }

  private nonisolated func timeToOpen(_ engine: Engine) async throws -> Double {
    let begun = ContinuousClock.now
    try await engine.open()
    return begun.duration(to: .now).seconds
  }

  private func measure(_ voice: Voice, minutes: Double, battery: String) async throws {
    let engine = voice.make()
    let system = "iOS \(UIDevice.current.systemVersion), \(Phone.model)"
    note("== \(voice.name) ==\n\(Date.now.formatted(date: .abbreviated, time: .shortened)), \(system)")
    let before = Phone.megabytes()
    do {
      mark("Opening \(voice.name) for the first time.")
      let firstOpen = try await timeToOpen(engine)
      _ = try await say(Line.all[0], with: engine)
      await engine.close()
      mark("Opening \(voice.name) again.")
      let open = try await timeToOpen(engine)
      let cold = try await say(Line.all[0], with: engine)
      let warm = try await say(Line.all[1], with: engine)
      note(
        """
        Opens in \(short(firstOpen)) s the first time, \(short(open)) s after that
        First sound \(short(open + cold.first)) s after a tap, \(short(warm.first)) s once it is open
        First whole line \(short(open + cold.whole)) s after a tap, \(short(warm.whole)) s once it is open
        """)
      try await readLong(voice, engine, minutes: minutes, battery: battery, before: before)
    } catch {
      await engine.close()
      throw error
    }
    await engine.close()
  }

  private func readLong(_ voice: Voice, _ engine: Engine, minutes: Double, battery: String, before: Double) async throws {
    let player = try Player(keepingIn: folder.appending(path: "\(voice.rawValue).m4a"))
    defer { player.stop() }
    let begun = ContinuousClock.now
    let workBefore = Phone.work()
    var peak = 0.0
    var hottest = ProcessInfo.processInfo.thermalState
    var locked = 0
    var spoken = 0.0
    var busy = 0.0
    var busyLocked = 0.0
    var spokenLocked = 0.0
    var slowest = 0.0
    var index = 0

    let watch = Task { @MainActor in
      while !Task.isCancelled {
        peak = max(peak, Phone.megabytes())
        let heat = ProcessInfo.processInfo.thermalState
        if heat.rawValue > hottest.rawValue { hottest = heat }
        if UIApplication.shared.applicationState == .background { locked += 1 }
        try? await Task.sleep(for: .seconds(1))
      }
    }
    defer { watch.cancel() }

    // Stop ends the reading early, and what was measured until then still counts.
    while spoken < minutes * 60, !Task.isCancelled {
      // A voice that can't keep up would go on for hours.
      if begun.duration(to: .now).seconds > minutes * 180 + 60 {
        note("Too slow: ended early.")
        break
      }
      // Half a minute ahead is enough, as in Listen, and the phone can rest.
      if player.ahead > 30 {
        try? await Task.sleep(for: .seconds(1))
        continue
      }
      let line = Line.all[index % Line.all.count]
      index += 1
      let isLocked = UIApplication.shared.applicationState == .background
      let said = try await say(line, with: engine)
      let seconds = Double(said.samples.count) / 24_000
      try player.add(said.samples)
      spoken += seconds
      busy += said.whole
      slowest = max(slowest, said.whole / max(seconds, 0.1))
      if isLocked {
        busyLocked += said.whole
        spokenLocked += seconds
      }
      mark("Reading with \(voice.name): \(short(spoken / 60)) of \(short(minutes)) minutes ready.")
    }
    while player.ahead > 0, !Task.isCancelled {
      try? await Task.sleep(for: .seconds(1))
    }
    if spoken == 0 { throw CancellationError() }

    let took = begun.duration(to: .now).seconds
    var lines = [
      (Task.isCancelled ? "Stopped early. " : "") + "Read \(index) lines, \(short(spoken / 60)) minutes of speech, in \(short(took / 60)) minutes",
      "Work for each second of speech: \(short(busy / spoken)) s, slowest line \(short(slowest)) s",
      "Phone locked or app away for \(locked) s"
        + (spokenLocked > 0 ? ", work then \(short(busyLocked / spokenLocked)) s for each second" : ""),
      "Gaps: \(player.gaps), \(short(player.silence)) s in all",
      "Memory: \(Int(before)) MB before, \(Int(peak)) MB at most",
      "Heat: \(Phone.name(of: hottest)) at most",
    ]
    if let workBefore, let after = Phone.work() {
      lines.append(
        "Processor \(short(after.seconds - workBefore.seconds)) s, energy \(short(after.joules - workBefore.joules)) J by iOS's count")
    }
    if !battery.isEmpty { lines.append("Battery at the start: \(battery)%") }
    note(lines.joined(separator: "\n") + "\n")
  }

  func addBattery(_ percent: String) { note("Battery now: \(percent)%\n") }

  private func short(_ number: Double) -> String { String(format: number < 10 ? "%.2f" : "%.1f", number) }
}

private final class FirstMoment: @unchecked Sendable {
  private let lock = NSLock()
  private var kept: Double?
  var seconds: Double? { lock.withLock { kept } }
  func note(_ seconds: Double) { lock.withLock { if kept == nil { kept = seconds } } }
}
