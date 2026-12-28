import Foundation

/// The files of the voice in the app's cache folder.
enum PhononFiles {
  private static let files = FileManager.default
  /// Every file with its size, written once all of it works.
  private static func list(in folder: URL) -> URL { folder.appendingPathComponent("installed.json") }

  static func areWhole(in folder: URL) -> Bool {
    guard let data = try? Data(contentsOf: list(in: folder)),
      let sizes = try? JSONDecoder().decode([String: Int].self, from: data)
    else { return false }
    return !sizes.isEmpty && sizes.allSatisfy { size(of: folder.appendingPathComponent($0.key)) == $0.value }
  }

  /// All of it but the speakers nobody can pick. The download goes first, because the rest needs the room.
  static func unpack(_ download: URL, into folder: URL, speakers: [String]) throws {
    if files.fileExists(atPath: folder.path) { try files.removeItem(at: folder) }
    let wanted = Set(speakers.map { "voices/\($0).safetensors" })
    for entry in try ZipFile(download).entries {
      // Everything is in one folder of its own.
      let path = entry.name.split(separator: "/").dropFirst().joined(separator: "/")
      if path.isEmpty || entry.name.hasSuffix("/") { continue }
      if path.hasPrefix("voices/") && !wanted.contains(path) { continue }
      guard !path.split(separator: "/").contains("..") else { throw PhononProblem("The download has a strange name in it.") }
      let file = folder.appendingPathComponent(path)
      try files.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
      try entry.write(to: file)
    }
    try files.removeItem(at: download)
  }

  /// What the phone made of the models is all it needs from then on, so the models themselves go.
  static func finish(_ folder: URL) throws {
    for item in try files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
    where item.pathExtension == "mlpackage" {
      let name = item.deletingPathExtension().lastPathComponent + ".mlmodelc"
      try files.removeItem(at: item)
      // iOS leaves its own copy behind.
      try? files.removeItem(at: files.temporaryDirectory.appendingPathComponent(name))
    }
    var sizes: [String: Int] = [:]
    for path in try files.subpathsOfDirectory(atPath: folder.path) {
      if let size = size(of: folder.appendingPathComponent(path)) { sizes[path] = size }
    }
    try JSONEncoder().encode(sizes).write(to: list(in: folder), options: .atomic)
  }

  /// Nil for a folder, and for what isn't there.
  private static func size(of file: URL) -> Int? {
    guard let about = try? files.attributesOfItem(atPath: file.path), about[.type] as? FileAttributeType == .typeRegular
    else { return nil }
    return (about[.size] as? NSNumber)?.intValue
  }
}
