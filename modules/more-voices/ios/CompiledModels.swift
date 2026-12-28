import CoreML
import Foundation

/// For a voice whose models arrive as its makers saved them. The phone makes its own version of each once.
enum CompiledModels {
  private static let files = FileManager.default
  /// Every file with its size, written once all of it works.
  private static func list(in folder: URL) -> URL { folder.appendingPathComponent("installed.json") }

  static func place(of name: String, in folder: URL) -> URL { folder.appendingPathComponent("\(name).mlmodelc") }

  /// Whether all of it is still there. iOS may empty the cache folder.
  static func areWhole(in folder: URL) -> Bool {
    guard let data = try? Data(contentsOf: list(in: folder)),
      let sizes = try? JSONDecoder().decode([String: Int].self, from: data)
    else { return false }
    return !sizes.isEmpty && sizes.allSatisfy { size(of: folder.appendingPathComponent($0.key)) == $0.value }
  }

  static func make(in folder: URL) throws {
    for package in try packages(in: folder) {
      let place = place(of: package.deletingPathExtension().lastPathComponent, in: folder)
      let made = try MLModel.compileModel(at: package)
      if files.fileExists(atPath: place.path) { try files.removeItem(at: place) }
      try files.moveItem(at: made, to: place)
    }
  }

  /// The phone's own version is all it needs from then on, so what arrived goes.
  static func finish(_ folder: URL) throws {
    for package in try packages(in: folder) { try files.removeItem(at: package) }
    var sizes: [String: Int] = [:]
    for path in try files.subpathsOfDirectory(atPath: folder.path) {
      if let size = size(of: folder.appendingPathComponent(path)) { sizes[path] = size }
    }
    try JSONEncoder().encode(sizes).write(to: list(in: folder), options: .atomic)
  }

  private static func packages(in folder: URL) throws -> [URL] {
    try files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil).filter { $0.pathExtension == "mlpackage" }
  }

  /// Nil for a folder, and for what isn't there.
  private static func size(of file: URL) -> Int? {
    guard let about = try? files.attributesOfItem(atPath: file.path), about[.type] as? FileAttributeType == .typeRegular
    else { return nil }
    return (about[.size] as? NSNumber)?.intValue
  }
}
