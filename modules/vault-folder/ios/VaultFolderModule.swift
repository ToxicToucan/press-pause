import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

/// One folder in Files that the player picked, such as a vault of Obsidian. iOS gives an app such a folder until
/// it closes. A bookmark brings it back the next time. Everything in it is read and written with a file
/// coordinator, because Obsidian and iCloud use the same files.
public final class VaultFolderModule: Module {
  /// Files are slow in iCloud, and nothing else in the app may wait for them.
  private let queue = DispatchQueue(label: "vault-folder", qos: .utility)
  private let key = "vaultFolder.bookmark"
  private var picking: FolderPicking?
  /// Only used on `queue`.
  private var picked: URL?
  private var root: URL?
  /// Only used on the main thread.
  private var task = UIBackgroundTaskIdentifier.invalid
  /// How many still need it.
  private var holding = 0

  public func definition() -> ModuleDefinition {
    Name("VaultFolder")

    /// "picked", "cancelled", or "blocked" when iOS keeps the folder to itself, as it does for some sideloaded apps.
    AsyncFunction("pick") { (promise: Promise) in
      guard let above = self.appContext?.utilities?.currentViewController() else {
        throw VaultError("There is no page to show the folders on.")
      }
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
      let picking = FolderPicking { [weak self] answer in
        self?.picking = nil
        guard let self, let answer else { return promise.resolve("cancelled") }
        self.queue.async {
          promise.resolve(answer.first.map(self.keep) == true ? "picked" : "blocked")
        }
      }
      self.picking = picking
      picker.delegate = picking
      above.present(picker, animated: true)
    }.runOnQueue(.main)

    /// Opens the folder from last time. `name` is the folder in it that belongs to this app. Null when none was
    /// picked, and `isOpen` is false when it can't be reached.
    AsyncFunction("open") { (name: String, recordFile: String) -> [String: Any]? in
      guard let saved = UserDefaults.standard.data(forKey: self.key) else { return nil }
      if self.picked == nil {
        var isStale = false
        guard let url = try? URL(resolvingBookmarkData: saved, bookmarkDataIsStale: &isStale) else {
          return ["isOpen": false]
        }
        _ = url.startAccessingSecurityScopedResource()
        self.picked = url
        if isStale, let fresh = try? url.bookmarkData() {
          UserDefaults.standard.set(fresh, forKey: self.key)
        }
      }
      guard let picked = self.picked, let inside = try? FileManager.default.contentsOfDirectory(atPath: picked.path) else {
        self.letGo()
        return ["isOpen": false]
      }
      // Picking the app's own folder means the same as picking the vault around it.
      let isOurs = inside.contains(recordFile)
      self.root = isOurs ? picked : picked.appendingPathComponent(name, isDirectory: true)
      return ["isOpen": true, "name": picked.lastPathComponent, "isVault": isOurs || inside.contains(".obsidian")]
    }.runOnQueue(queue)

    AsyncFunction("forget") { () -> Void in
      self.letGo()
      UserDefaults.standard.removeObject(forKey: self.key)
    }.runOnQueue(queue)

    AsyncFunction("list") { () -> [String: Any] in
      let root = try self.folder()
      var files: [[String: Any]] = []
      var waiting: [String] = []
      let manager = FileManager.default
      guard manager.fileExists(atPath: root.path) else { return ["files": files, "waiting": waiting] }
      // Asked for by itself, because the walk below says nothing when it may not look.
      _ = try manager.contentsOfDirectory(atPath: root.path)
      guard let walk = manager.enumerator(atPath: root.path) else { throw VaultError("The folder can't be read.") }
      let keys: Set<URLResourceKey> = [
        .isDirectoryKey, .fileSizeKey, .contentModificationDateKey, .ubiquitousItemDownloadingStatusKey,
      ]
      for case let path as String in walk {
        let url = root.appendingPathComponent(path)
        let name = url.lastPathComponent
        let values = try? url.resourceValues(forKeys: keys)
        if values?.isDirectory == true {
          if name.hasPrefix(".") { walk.skipDescendants() }
          continue
        }
        let plain = path.precomposedStringWithCanonicalMapping
        if name.hasPrefix(".") {
          // A file that only iCloud has is a small one with this name on older versions of iOS.
          if name.hasSuffix(".icloud") {
            let real = String(name.dropFirst().dropLast(".icloud".count)).precomposedStringWithCanonicalMapping
            waiting.append(String(plain.dropLast(name.precomposedStringWithCanonicalMapping.count)) + real)
            try? manager.startDownloadingUbiquitousItem(at: url.deletingLastPathComponent().appendingPathComponent(real))
          }
          continue
        }
        if let status = values?.ubiquitousItemDownloadingStatus, status != .current {
          waiting.append(plain)
          try? manager.startDownloadingUbiquitousItem(at: url)
          continue
        }
        files.append([
          "path": plain,
          "size": values?.fileSize ?? 0,
          "modified": values?.contentModificationDate?.timeIntervalSince1970 ?? 0,
        ])
      }
      return ["files": files, "waiting": waiting]
    }.runOnQueue(queue)

    AsyncFunction("read") { (path: String) -> String? in
      let url = try self.at(path)
      guard FileManager.default.fileExists(atPath: url.path) else { return nil }
      let data = try self.coordinate { coordinator, error, done in
        coordinator.coordinate(readingItemAt: url, options: [], error: error) { real in
          done(Result { try Data(contentsOf: real) })
        }
      }
      // What isn't text gets a sign in it that says so.
      return String(decoding: data, as: UTF8.self)
    }.runOnQueue(queue)

    AsyncFunction("size") { (path: String) -> Int? in
      try self.at(path).resourceValues(forKeys: [.fileSizeKey]).fileSize
    }.runOnQueue(queue)

    AsyncFunction("write") { (path: String, text: String) in
      try self.write(Data(text.utf8), to: path)
    }.runOnQueue(queue)

    AsyncFunction("writePicture") { (path: String, base64: String) in
      guard let data = Data(base64Encoded: base64) else { throw VaultError("This isn't a picture.") }
      try self.write(data, to: path)
    }.runOnQueue(queue)

    /// Takes a file away, and the folders that are empty without it.
    AsyncFunction("remove") { (path: String) in
      let root = try self.folder()
      let url = try self.at(path)
      guard FileManager.default.fileExists(atPath: url.path) else { return }
      try self.coordinate { coordinator, error, done in
        coordinator.coordinate(writingItemAt: url, options: .forDeleting, error: error) { real in
          done(Result { try FileManager.default.removeItem(at: real) })
        }
      }
      var above = url.deletingLastPathComponent()
      while above.path.count > root.path.count,
        let left = try? FileManager.default.contentsOfDirectory(atPath: above.path),
        left.allSatisfy({ $0 == ".DS_Store" })
      {
        try? FileManager.default.removeItem(at: above)
        above.deleteLastPathComponent()
      }
    }.runOnQueue(queue)

    /// Asks iOS for the few seconds it takes to finish after the player leaves the app. Obsidian and the
    /// sync both ask, and the last one that is done ends it.
    AsyncFunction("holdOn") { () -> Void in
      self.holding += 1
      guard self.task == .invalid else { return }
      self.task = UIApplication.shared.beginBackgroundTask { [weak self] in self?.endTask() }
    }.runOnQueue(.main)

    AsyncFunction("isDone") { () -> Void in
      self.holding -= 1
      if self.holding <= 0 { self.endTask() }
    }.runOnQueue(.main)
  }

  /// Tells iOS that the app is done and may be put to sleep.
  private func endTask() {
    holding = 0
    guard task != .invalid else { return }
    UIApplication.shared.endBackgroundTask(task)
    task = .invalid
  }

  private func letGo() {
    picked?.stopAccessingSecurityScopedResource()
    picked = nil
    root = nil
  }

  /// Remembers the folder for the next time the app opens. False when iOS doesn't allow it.
  private func keep(_ url: URL) -> Bool {
    let isOpen = url.startAccessingSecurityScopedResource()
    guard let bookmark = try? url.bookmarkData() else {
      if isOpen { url.stopAccessingSecurityScopedResource() }
      return false
    }
    letGo()
    picked = url
    UserDefaults.standard.set(bookmark, forKey: key)
    return true
  }

  private func folder() throws -> URL {
    guard let root else { throw VaultError("The folder isn't open.") }
    return root
  }

  /// Never outside of the folder, whatever a name in it says.
  private func at(_ path: String) throws -> URL {
    guard !path.isEmpty, !path.split(separator: "/", omittingEmptySubsequences: false).contains(where: { $0.isEmpty || $0 == ".." })
    else { throw VaultError("This file isn't in the folder.") }
    return try folder().appendingPathComponent(path)
  }

  /// Writes a file as a whole, never half of it.
  private func write(_ data: Data, to path: String) throws {
    let url = try at(path)
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try coordinate { coordinator, error, done in
      coordinator.coordinate(writingItemAt: url, options: .forReplacing, error: error) { real in
        done(Result { try data.write(to: real, options: .atomic) })
      }
    }
  }

  /// Other apps, such as Obsidian and iCloud, can use the same file. iOS lets them take turns through this.
  private func coordinate<T>(
    _ work: (NSFileCoordinator, NSErrorPointer, @escaping (Result<T, Error>) -> Void) -> Void
  ) throws -> T {
    var problem: NSError?
    var result: Result<T, Error>?
    work(NSFileCoordinator(), &problem) { result = $0 }
    if let problem { throw problem }
    guard let result else { throw VaultError("The file didn't answer.") }
    return try result.get()
  }
}

final class VaultError: GenericException<String> {
  override var reason: String { param }
}

/// Stays alive while the picker shows. The answer is nil when the player closed it, and empty when iOS gave nothing.
private final class FolderPicking: NSObject, UIDocumentPickerDelegate {
  private var answer: (([URL]?) -> Void)?

  init(answer: @escaping ([URL]?) -> Void) {
    self.answer = answer
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    answer?(urls)
    answer = nil
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    answer?(nil)
    answer = nil
  }
}
