import Foundation

// The app and both of its extensions compile this file. The plugins copy it over.

/// The folder of the app group, which the app and its extensions can all reach.
public enum SharedGroup {
  /// Nil when whoever signed the app gave it no app group. Other apps signed the same way may use the
  /// same group, so whatever goes in here needs a folder of its own.
  public static let container: URL? = {
    let configured = Bundle.main.object(forInfoDictionaryKey: "GlanceGroup") as? String
    let granted = SignedGroups.read()
    let own = granted.filter { $0 == configured }
    let candidates = own + granted.sorted() + [configured].compactMap { $0 }
    for group in candidates where !group.contains("*") {
      if let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) {
        return container
      }
    }
    return nil
  }()
}

/// A sideloading tool gives the app the groups of its own certificate, under other names than ours, and
/// may take the provisioning profile out. The signature inside the running program always has the real ones.
private enum SignedGroups {
  static func read() -> [String] {
    guard
      let file = Bundle.main.executableURL,
      let data = try? Data(contentsOf: file, options: .mappedIfSafe),
      let entitlements = entitlements(in: data),
      let list = try? PropertyListSerialization.propertyList(from: entitlements, format: nil) as? [String: Any]
    else { return [] }
    return list["com.apple.security.application-groups"] as? [String] ?? []
  }

  private static func entitlements(in data: Data) -> Data? {
    func number(_ offset: Int, bigEndian: Bool) -> Int? {
      guard offset >= 0, offset + 4 <= data.count else { return nil }
      let bytes = (0..<4).map { UInt32(data[data.startIndex + offset + (bigEndian ? $0 : 3 - $0)]) }
      return Int(bytes.reduce(0) { $0 << 8 | $1 })
    }
    // A file with several kinds of code starts with a list of them. The last is as good as any.
    var start = 0
    if number(0, bigEndian: true) == 0xcafe_babe, let count = number(4, bigEndian: true), count > 0, count < 16 {
      guard let offset = number(8 + (count - 1) * 20 + 8, bigEndian: true) else { return nil }
      start = offset
    }
    guard number(start, bigEndian: false) == 0xfeed_facf, let commands = number(start + 16, bigEndian: false)
    else { return nil }
    var command = start + 32
    for _ in 0..<commands {
      guard let kind = number(command, bigEndian: false), let size = number(command + 4, bigEndian: false), size >= 8
      else { return nil }
      if kind == 0x1d, let offset = number(command + 8, bigEndian: false) {
        let signature = start + offset
        guard number(signature, bigEndian: true) == 0xfade_0cc0, let count = number(signature + 8, bigEndian: true)
        else { return nil }
        for index in 0..<min(count, 64) {
          guard
            number(signature + 12 + index * 8, bigEndian: true) == 5,
            let place = number(signature + 16 + index * 8, bigEndian: true),
            let length = number(signature + place + 4, bigEndian: true), length > 8,
            signature + place + length <= data.count
          else { continue }
          return Data(data[(data.startIndex + signature + place + 8)..<(data.startIndex + signature + place + length)])
        }
        return nil
      }
      command += size
    }
    return nil
  }
}
