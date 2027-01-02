import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

/// One folder in Files that someone picked for backups. iOS gives an app such a folder until it closes, and a
/// bookmark brings it back the next time. Everything goes through a file coordinator, because iCloud uses the
/// same files.
public final class BackupFolderModule: Module {
  /// A backup can have hundreds of MB, and nothing else in the app may wait for it.
  private let queue = DispatchQueue(label: "backup-folder", qos: .utility)
  private let key = "backupFolder.bookmark"
  /// What a file is called while it isn't whole.
  private let half = ".half-"
  private var picking: FolderPicking?
  /// Only used on `queue`.
  private var folder: URL?

  public func definition() -> ModuleDefinition {
    Name("BackupFolder")

    /// "picked", "cancelled", or "blocked" when iOS keeps the folder to itself, as it does for some sideloaded apps.
    AsyncFunction("pick") { (promise: Promise) in
      guard let above = self.appContext?.utilities?.currentViewController() else {
        throw FolderError("There is no page to show the folders on.")
      }
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
      let picking = FolderPicking { [weak self] answer in
        self?.picking = nil
        guard let self, let answer else { return promise.resolve("cancelled") }
        self.queue.async { promise.resolve(answer.first.map(self.keep) == true ? "picked" : "blocked") }
      }
      self.picking = picking
      picker.delegate = picking
      above.present(picker, animated: true)
    }.runOnQueue(.main)

    /// Null when no folder was picked. `isOpen` is false when it can't be reached now.
    AsyncFunction("look") { () -> [String: Any]? in
      guard UserDefaults.standard.data(forKey: self.key) != nil else { return nil }
      guard let folder = try? self.opened() else { return ["isOpen": false, "name": ""] }
      let isThere = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) != nil
      if !isThere { self.letGo() }
      return ["isOpen": isThere, "name": folder.lastPathComponent]
    }.runOnQueue(queue)

    AsyncFunction("forget") { () -> Void in
      self.letGo()
      UserDefaults.standard.removeObject(forKey: self.key)
    }.runOnQueue(queue)

    /// The files in it, without those in folders of their own. One that only iCloud has counts too.
    AsyncFunction("list") { () -> [[String: Any]] in
      let folder = try self.opened()
      let keys: Set<URLResourceKey> = [.isDirectoryKey, .fileSizeKey]
      let all = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: Array(keys))
      return all.compactMap { file in
        let values = try? file.resourceValues(forKeys: keys)
        guard values?.isDirectory != true else { return nil }
        let name = file.lastPathComponent.precomposedStringWithCanonicalMapping
        // Older versions of iOS leave a small file with such a name for one that is in iCloud only.
        if name.hasPrefix("."), name.hasSuffix(".icloud") {
          return ["name": String(name.dropFirst().dropLast(".icloud".count)), "size": 0]
        }
        return name.hasPrefix(".") ? nil : ["name": name, "size": values?.fileSize ?? 0]
      }
    }.runOnQueue(queue)

    /// Puts a whole file in it, and says how large it is there. Until it is whole, it has another name.
    AsyncFunction("put") { (source: URL, name: String) -> Int in
      let target = try self.at(name)
      let part = try self.at(self.half + name)
      let files = FileManager.default
      // What an app that was closed left behind.
      for old in try files.contentsOfDirectory(atPath: target.deletingLastPathComponent().path)
      where old.hasPrefix(self.half) {
        try? files.removeItem(at: try self.at(old))
      }
      do {
        try self.coordinate(part, .forReplacing) { try files.copyItem(at: source, to: $0) }
        try self.coordinate(target, .forReplacing) { real in
          if files.fileExists(atPath: real.path) { try files.removeItem(at: real) }
          try files.moveItem(at: part, to: real)
        }
      } catch {
        try? files.removeItem(at: part)
        throw error
      }
      return try files.attributesOfItem(atPath: target.path)[.size] as? Int ?? 0
    }.runOnQueue(queue)

    AsyncFunction("remove") { (name: String) in
      try self.coordinate(try self.at(name), .forDeleting) { try FileManager.default.removeItem(at: $0) }
    }.runOnQueue(queue)
  }

  private func letGo() {
    folder?.stopAccessingSecurityScopedResource()
    folder = nil
  }

  /// Remembers the folder for the next time the app opens. False when iOS doesn't allow it.
  private func keep(_ url: URL) -> Bool {
    let isOpen = url.startAccessingSecurityScopedResource()
    guard let bookmark = try? url.bookmarkData() else {
      if isOpen { url.stopAccessingSecurityScopedResource() }
      return false
    }
    letGo()
    folder = url
    UserDefaults.standard.set(bookmark, forKey: key)
    return true
  }

  private func opened() throws -> URL {
    if let folder { return folder }
    guard let saved = UserDefaults.standard.data(forKey: key) else { throw FolderError("No folder was picked.") }
    var isStale = false
    let url = try URL(resolvingBookmarkData: saved, bookmarkDataIsStale: &isStale)
    _ = url.startAccessingSecurityScopedResource()
    folder = url
    if isStale, let fresh = try? url.bookmarkData() { UserDefaults.standard.set(fresh, forKey: key) }
    return url
  }

  /// Never outside of the folder, whatever a name says.
  private func at(_ name: String) throws -> URL {
    guard !name.isEmpty, name != ".", name != "..", !name.contains("/") else {
      throw FolderError("This file isn't in the folder.")
    }
    return try opened().appendingPathComponent(name, isDirectory: false)
  }

  /// iCloud can use the same file. iOS lets them take turns through this.
  private func coordinate(
    _ url: URL, _ how: NSFileCoordinator.WritingOptions, _ work: @escaping (URL) throws -> Void
  ) throws {
    var problem: NSError?
    var result: Result<Void, Error>?
    NSFileCoordinator().coordinate(writingItemAt: url, options: how, error: &problem) { real in
      result = Result { try work(real) }
    }
    if let problem { throw problem }
    guard let result else { throw FolderError("The file didn't answer.") }
    try result.get()
  }
}

final class FolderError: GenericException<String> {
  override var reason: String { param }
}

/// Stays alive while the picker shows. The answer is nil when it was closed, and empty when iOS gave nothing.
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
