import UIKit

#if canImport(Glance)
  // In the app this is a module. The extension has the file itself.
  import Glance
#endif

// Both the app and its share extension compile this file. plugins/with-share-in.js copies it over.

/// One thing that was shared, on its way from the extension to the app: a folder with `item.json` in it and
/// the pictures beside that. src/state/files/share-box.ts reads it.
enum Parcel {
  static let list = "item.json"

  /// Where a parcel waits for the app. Nil without an app group.
  private static let shelf = SharedGroup.container?.appendingPathComponent("game-journal-shared", isDirectory: true)

  /// Only apps from the same developer can see a clipboard with a name, and iOS doesn't ask about it.
  /// It's the way around for a copy of the app that was signed without an app group.
  private static let board = UIPasteboard.Name("com.toxictoucan.gamejournal.shared")
  private static let boardType = "com.toxictoucan.gamejournal.parcel"
  /// An extension that uses more than about 120 MB is closed by iOS.
  private static let mostOnBoard = 40_000_000

  static var hasShelf: Bool { shelf != nil }

  /// Called by the extension. False when there was no way to hand it over.
  static func send(_ folder: URL) -> Bool {
    let files = FileManager.default
    guard let shelf else { return sendOnBoard(folder) }
    do {
      try files.createDirectory(at: shelf, withIntermediateDirectories: true)
      // A name with a dot in front isn't looked at, so the app never finds half a parcel.
      let half = shelf.appendingPathComponent(".\(folder.lastPathComponent)")
      try files.copyItem(at: folder, to: half)
      try files.moveItem(at: half, to: shelf.appendingPathComponent(folder.lastPathComponent))
      return true
    } catch {
      return false
    }
  }

  /// The way around, without an app group: the whole folder goes on the clipboard as one thing.
  private static func sendOnBoard(_ folder: URL) -> Bool {
    let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.fileSizeKey])) ?? []
    let size = files.reduce(0) { $0 + ((try? $1.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0) }
    guard size <= mostOnBoard, let wrapper = try? FileWrapper(url: folder, options: .immediate) else { return false }
    wrapper.preferredFilename = folder.lastPathComponent
    let outside = FileWrapper(directoryWithFileWrappers: [folder.lastPathComponent: wrapper])
    guard let data = outside.serializedRepresentation, let board = UIPasteboard(name: board, create: true)
    else { return false }
    board.addItems([[boardType: data]])
    return true
  }

  /// Called by the app. Brings everything that waits into its own folder.
  static func collect(into folder: URL) throws {
    let files = FileManager.default
    try files.createDirectory(at: folder, withIntermediateDirectories: true)
    if let shelf, let waiting = try? files.contentsOfDirectory(at: shelf, includingPropertiesForKeys: nil) {
      for parcel in waiting where !parcel.lastPathComponent.hasPrefix(".") {
        try move(parcel, into: folder)
      }
    }
    guard let board = UIPasteboard(name: board, create: false), board.numberOfItems > 0 else { return }
    let all = board.data(forPasteboardType: boardType, inItemSet: IndexSet(integersIn: 0..<board.numberOfItems)) ?? []
    for data in all {
      guard let wrappers = FileWrapper(serializedRepresentation: data)?.fileWrappers else { continue }
      for (name, wrapper) in wrappers where !name.contains("/") && !name.hasPrefix(".") {
        let place = folder.appendingPathComponent(name)
        if !files.fileExists(atPath: place.path) { try wrapper.write(to: place, options: .atomic, originalContentsURL: nil) }
      }
    }
    board.items = []
  }

  /// One that is there already was brought in before, so it only has to go.
  private static func move(_ parcel: URL, into folder: URL) throws {
    let place = folder.appendingPathComponent(parcel.lastPathComponent)
    if FileManager.default.fileExists(atPath: place.path) {
      try FileManager.default.removeItem(at: parcel)
    } else {
      try FileManager.default.moveItem(at: parcel, to: place)
    }
  }
}
