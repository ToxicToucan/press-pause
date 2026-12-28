import UIKit

/// Brings the keys up before the box they are for is there, or keeps them up while one box makes way for
/// the next. It is a box that nobody sees. The next one takes the keys over from it.
final class KeyHolder {
  static let shared = KeyHolder()
  /// The keys are not going away, so the box that had them has nothing to say about it.
  private(set) var isTaking = false
  private let box = HeldBox(frame: CGRect(x: 0, y: -60, width: 40, height: 20))
  private var turn = 0
  /// If no box comes for them, the keys go away again.
  private static let patience = 1.5

  private init() {
    box.alpha = 0
    box.accessibilityElementsHidden = true
    // The same keys as in a NoteEditorView, or they would change under the finger.
    box.autocorrectionType = .no
    box.spellCheckingType = .no
    box.smartDashesType = .no
    box.smartInsertDeleteType = .no
    if #available(iOS 17.0, *) { box.inlinePredictionType = .no }
  }

  func take(isDark: Bool, capitalizes: Bool) {
    let windows = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.windows }
    guard let window = windows.joined().first(where: \.isKeyWindow) else { return }
    box.keyboardAppearance = isDark ? .dark : .light
    box.autocapitalizationType = capitalizes ? .sentences : .none
    box.text = ""
    window.addSubview(box)
    isTaking = true
    box.isHolding = box.becomeFirstResponder()
    isTaking = false
    filmLog("take \(box.isHolding)")
    turn += 1
    let mine = turn
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.patience) { [weak self] in
      guard let self, self.turn == mine else { return }
      self.letGo()
      // Without the keys, this only takes it away.
      self.box.resignFirstResponder()
      self.box.removeFromSuperview()
    }
  }

  /// The next box is there and asks for the keys itself.
  func letGo() { box.isHolding = false }
}

/// iOS takes the keys away from every box while one page makes way for another. This one keeps them.
private final class HeldBox: UITextView {
  var isHolding = false

  override var canResignFirstResponder: Bool { !isHolding && super.canResignFirstResponder }

  override func resignFirstResponder() -> Bool {
    filmLog("resign, holding \(isHolding)\n" + Thread.callStackSymbols.prefix(14).joined(separator: "\n"))
    return isHolding ? false : super.resignFirstResponder()
  }
}

/// Only for the film. Taken out before this is merged.
func filmLog(_ words: String) {
  let line = "\(Date().timeIntervalSince1970) \(words)\n"
  let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("film.log")
  if let handle = try? FileHandle(forWritingTo: file) {
    handle.seekToEndOfFile()
    handle.write(Data(line.utf8))
    try? handle.close()
  } else {
    try? line.write(to: file, atomically: true, encoding: .utf8)
  }
}
let filmWatch: Void = {
  for name in [UIResponder.keyboardWillShowNotification, UIResponder.keyboardDidShowNotification, UIResponder.keyboardWillHideNotification, UIResponder.keyboardDidHideNotification] {
    NotificationCenter.default.addObserver(forName: name, object: nil, queue: nil) { _ in filmLog(name.rawValue) }
  }
}()
