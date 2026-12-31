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

  /// Takes the keys, before the next box is there.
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
    isHolding ? false : super.resignFirstResponder()
  }
}
