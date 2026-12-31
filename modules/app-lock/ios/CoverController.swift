import UIKit

/// The page over a locked app: the pause mark, a line that says it is locked, and a button to ask again.
final class CoverController: UIViewController {
  var look: [String: String] {
    didSet { if isViewLoaded { draw() } }
  }

  private let onUnlock: () -> Void
  private let mark = MarkView()
  private let words = UILabel()
  private let button = UIButton(type: .custom)

  init(look: [String: String], onUnlock: @escaping () -> Void) {
    self.look = look
    self.onUnlock = onUnlock
    super.init(nibName: nil, bundle: nil)
  }

  required init?(coder: NSCoder) { nil }

  override var preferredStatusBarStyle: UIStatusBarStyle {
    look["statusBar"] == "dark" ? .darkContent : .lightContent
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.accessibilityViewIsModal = true
    // Bigger letters would push the button off a small screen.
    view.maximumContentSizeCategory = .accessibilityLarge
    words.numberOfLines = 0
    words.textAlignment = .center
    words.adjustsFontForContentSizeCategory = true
    button.layer.borderWidth = 2
    button.addAction(UIAction { [weak self] _ in self?.onUnlock() }, for: .touchUpInside)

    let stack = UIStackView(arrangedSubviews: [mark, words, button])
    stack.axis = .vertical
    stack.alignment = .center
    stack.spacing = 24
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(stack)
    let safe = view.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
      mark.widthAnchor.constraint(equalToConstant: 56),
      mark.heightAnchor.constraint(equalToConstant: 64),
      button.heightAnchor.constraint(greaterThanOrEqualToConstant: 46),
      stack.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
      stack.centerYAnchor.constraint(equalTo: safe.centerYAnchor),
      stack.leadingAnchor.constraint(greaterThanOrEqualTo: safe.leadingAnchor, constant: 32),
      stack.trailingAnchor.constraint(lessThanOrEqualTo: safe.trailingAnchor, constant: -32),
    ])
    draw()
  }

  /// Puts the colors and words of the player's theme on the page.
  private func draw() {
    view.backgroundColor = color("background", 0x15151C)
    mark.color = color("mark", 0xE8A33D)
    words.text = look["title"] ?? "Your journal is locked"
    words.textColor = color("text", 0xE6E6EC)
    words.font = font(22, .title2)

    var plan = UIButton.Configuration.plain()
    plan.background.backgroundColor = color("button", 0xE8A33D)
    plan.background.cornerRadius = 0
    plan.contentInsets = NSDirectionalEdgeInsets(top: 10, leading: 24, bottom: 10, trailing: 24)
    var label = AttributeContainer()
    label.font = font(16.5, .body)
    label.foregroundColor = color("onButton", 0x15151C)
    plan.attributedTitle = AttributedString(look["unlock"] ?? "Unlock", attributes: label)
    button.configuration = plan
    button.layer.borderColor = color("line", 0xE6E6EC).cgColor
    setNeedsStatusBarAppearanceUpdate()
  }

  /// The app's own font is there once the app has started. Before that, one like it from the iPhone.
  private func font(_ size: CGFloat, _ style: UIFont.TextStyle) -> UIFont {
    let base =
      UIFont(name: "DepartureMono-Regular", size: size) ?? .monospacedSystemFont(ofSize: size, weight: .regular)
    return UIFontMetrics(forTextStyle: style).scaledFont(for: base)
  }

  /// A color of the theme, or the usual one when nothing was sent yet.
  private func color(_ name: String, _ usual: UInt32) -> UIColor {
    let text = look[name] ?? ""
    let value = text.count == 7 && text.hasPrefix("#") ? UInt32(text.dropFirst(), radix: 16) ?? usual : usual
    return UIColor(
      red: CGFloat((value >> 16) & 0xFF) / 255,
      green: CGFloat((value >> 8) & 0xFF) / 255,
      blue: CGFloat(value & 0xFF) / 255,
      alpha: 1
    )
  }
}

/// The two bookmarks from pause-mark.tsx, on the same grid of 14 by 16.
private final class MarkView: UIView {
  var color = UIColor.white {
    didSet { setNeedsDisplay() }
  }

  override init(frame: CGRect) {
    super.init(frame: frame)
    isOpaque = false
    contentMode = .redraw
  }

  required init?(coder: NSCoder) { nil }

  override func draw(_ rect: CGRect) {
    color.setFill()
    let dot = bounds.width / 14
    // Left edge, how wide, and how far down each part of a bookmark reaches.
    let parts: [(x: CGFloat, width: CGFloat, height: CGFloat)] = [
      (0, 1, 16), (1, 1, 15), (2, 2, 14), (4, 1, 15), (5, 1, 16),
    ]
    for start in [CGFloat(0), 8] {
      for part in parts {
        UIRectFill(CGRect(x: (start + part.x) * dot, y: 0, width: part.width * dot, height: part.height * dot))
      }
    }
  }
}
