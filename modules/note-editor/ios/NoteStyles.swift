import ExpoModulesCore
import UIKit

extension NSAttributedString.Key {
  /// Left out while drawing, and still in the text.
  static let noteHidden = NSAttributedString.Key("noteHidden")
  /// A sign that shows, because the cursor is on its line.
  static let noteFaded = NSAttributedString.Key("noteFaded")
  /// What is drawn in front of the line instead of its sign.
  static let noteSign = NSAttributedString.Key("noteSign")
}

final class NoteSign: NSObject {
  enum Kind { case box, ticked, dot, bar, rule }
  let kind: Kind
  let left: CGFloat

  init(_ kind: Kind, left: CGFloat = 0) {
    self.kind = kind
    self.left = left
  }

  override func isEqual(_ object: Any?) -> Bool {
    guard let other = object as? NoteSign else { return false }
    return other.kind == kind && other.left == left
  }

  override var hash: Int { left.hashValue }
}

/// Turns the numbers of `looksOf` into fonts and colors. The numbers are those of `looks` there.
struct NoteStyles {
  /// A box and the room after it, as on the page to read.
  static let signWidth: CGFloat = 30
  private static let step: CGFloat = 20

  let base: [NSAttributedString.Key: Any]
  private let look: NoteLook
  private let plain: UIFont
  private let bold: UIFont?
  private let italic: UIFont
  private let title: UIFont
  private let heading: UIFont
  private let doubled: NSShadow

  init(_ look: NoteLook) {
    self.look = look
    plain = Self.font(look.font, look.size)
    bold = look.boldFont.isEmpty ? nil : Self.font(look.boldFont, look.size)
    italic = Self.font(look.italicFont, look.size)
    title = Self.font(look.titleFont, look.titleSize)
    heading = Self.font(look.titleFont, look.headingSize)
    doubled = NSShadow()
    doubled.shadowOffset = CGSize(width: look.boldShift, height: 0)
    doubled.shadowBlurRadius = 0
    doubled.shadowColor = look.text
    base = [
      .font: plain,
      .foregroundColor: look.text,
      .paragraphStyle: Self.lines(look.lineHeight),
      .baselineOffset: Self.lift(plain, look.lineHeight),
    ]
  }

  /// Expo gives fonts names of its own, which iOS only knows as families.
  private static func font(_ name: String, _ size: Double) -> UIFont {
    let real = UIFont.fontNames(forFamilyName: name).first ?? name
    return UIFont(name: real, size: size) ?? .monospacedSystemFont(ofSize: size, weight: .regular)
  }

  /// Puts letters in the middle of their line, as React Native does on the page to read.
  private static func lift(_ font: UIFont, _ height: Double) -> CGFloat {
    max(0, (height - font.lineHeight) / 2)
  }

  private static func lines(
    _ height: Double, first: CGFloat = 0, rest: CGFloat = 0, before: CGFloat = 0, after: CGFloat = 0
  ) -> NSParagraphStyle {
    let style = NSMutableParagraphStyle()
    style.minimumLineHeight = height
    style.maximumLineHeight = height
    style.firstLineHeadIndent = first
    style.headIndent = rest
    style.paragraphSpacingBefore = before
    style.paragraphSpacing = after
    return style
  }

  func draw(_ string: String, _ runs: [Int]) -> NSAttributedString {
    let all = NSMutableAttributedString(string: string, attributes: base)
    let text = string as NSString
    for at in stride(from: 0, to: runs.count - 3, by: 4) {
      let from = runs[at]
      let to = runs[at + 1]
      guard from >= 0, from < to, to <= text.length else { continue }
      add(runs[at + 2], level: runs[at + 3], NSRange(location: from, length: to - from), to: all, text)
    }
    return all
  }

  private func add(
    _ look: Int, level: Int, _ range: NSRange, to all: NSMutableAttributedString, _ text: NSString
  ) {
    let colors = self.look
    let whole = text.paragraphRange(for: range)
    let left = CGFloat(max(0, level - 1)) * Self.step
    let isPlain = (all.attribute(.font, at: range.location, effectiveRange: nil) as? UIFont) == plain
    switch look {
    case 1, 2, 3:
      let font = look == 1 ? title : heading
      let height = look == 1 ? colors.titleLineHeight : colors.headingLineHeight
      all.addAttributes(
        [
          .font: font,
          .foregroundColor: look == 2 ? colors.link : colors.text,
          .baselineOffset: Self.lift(font, height),
          .paragraphStyle: Self.lines(height, before: range.location > 0 ? 8 : 0),
        ], range: whole)
    case 4:
      if let bold, isPlain {
        all.addAttribute(.font, value: bold, range: range)
      } else {
        all.addAttribute(.shadow, value: doubled, range: range)
      }
    case 5:
      if isPlain { all.addAttribute(.font, value: italic, range: range) }
    case 6:
      all.addAttribute(.strikethroughStyle, value: NSUnderlineStyle.single.rawValue, range: range)
    case 7:
      all.addAttribute(.backgroundColor, value: colors.raised, range: range)
    case 8:
      all.addAttributes([.backgroundColor: colors.marked, .foregroundColor: colors.onMarked], range: range)
    case 9:
      all.addAttributes(
        [.foregroundColor: colors.link, .underlineStyle: NSUnderlineStyle.single.rawValue], range: range)
    case 10:
      all.addAttribute(.noteHidden, value: true, range: range)
    case 11:
      for key: NSAttributedString.Key in [.underlineStyle, .strikethroughStyle, .shadow, .backgroundColor] {
        all.removeAttribute(key, range: range)
      }
      all.addAttributes([.foregroundColor: colors.muted, .noteFaded: true], range: range)
    case 12:
      all.addAttributes(
        [
          .foregroundColor: colors.muted, .noteSign: NoteSign(.bar),
          .paragraphStyle: Self.lines(colors.lineHeight, first: 18, rest: 18),
        ], range: whole)
    case 13, 14, 15:
      let sign = NoteSign(look == 13 ? .box : look == 14 ? .ticked : .dot, left: indent(of: whole, in: all))
      let start = sign.left + Self.signWidth
      all.addAttributes([.noteHidden: true, .noteSign: sign], range: range)
      all.addAttribute(
        .paragraphStyle, value: Self.lines(colors.lineHeight, first: start, rest: start, after: 4),
        range: whole)
    case 16:
      all.addAttributes(
        [.foregroundColor: colors.muted, .strikethroughStyle: NSUnderlineStyle.single.rawValue], range: range)
    case 17:
      all.addAttributes([.foregroundColor: UIColor.clear, .noteSign: NoteSign(.rule)], range: range)
    case 18:
      all.addAttribute(
        .paragraphStyle,
        value: Self.lines(colors.lineHeight, first: left, rest: left + Self.signWidth, after: 4), range: whole)
    default:
      break
    }
  }

  /// How far in the list is, which its own look said before the one of its sign.
  private func indent(of line: NSRange, in all: NSAttributedString) -> CGFloat {
    let style = all.attribute(.paragraphStyle, at: line.location, effectiveRange: nil) as? NSParagraphStyle
    return style?.firstLineHeadIndent ?? 0
  }
}

/// Draws the boxes, dots and lines that stand where the signs are left out.
final class NoteLayoutManager: NSLayoutManager {
  var look = NoteLook()

  override func drawBackground(forGlyphRange glyphs: NSRange, at origin: CGPoint) {
    super.drawBackground(forGlyphRange: glyphs, at: origin)
    guard let storage = textStorage else { return }
    let characters = characterRange(forGlyphRange: glyphs, actualGlyphRange: nil)
    storage.enumerateAttribute(.noteSign, in: characters) { value, range, _ in
      guard let sign = value as? NoteSign else { return }
      let glyph = glyphIndexForCharacter(at: NSMaxRange(range) - 1)
      guard glyph < numberOfGlyphs else { return }
      let line = lineFragmentRect(forGlyphAt: glyph, effectiveRange: nil)
        .offsetBy(dx: origin.x, dy: origin.y)
      let middle = line.minY + look.lineHeight / 2
      switch sign.kind {
      case .box, .ticked:
        drawBox(CGRect(x: line.minX + sign.left, y: middle - 10, width: 20, height: 20), sign.kind == .ticked)
      case .dot:
        look.accent.setFill()
        UIRectFill(CGRect(x: line.minX + sign.left + 7, y: middle - 3, width: 6, height: 6))
      case .rule:
        look.line.setFill()
        UIRectFill(CGRect(x: line.minX, y: middle - 1, width: line.width, height: 2))
      case .bar:
        look.accent.setFill()
        let part = glyphRange(forCharacterRange: range, actualCharacterRange: nil)
        enumerateLineFragments(forGlyphRange: part) { rect, _, _, _, _ in
          UIRectFill(CGRect(x: origin.x + rect.minX, y: origin.y + rect.minY, width: 4, height: rect.height))
        }
      }
    }
  }

  /// The tick of the app, on a grid of 11 by 10: left, top, width and height.
  private static let tick: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
    (9, 1, 2, 1), (8, 2, 2, 1), (7, 3, 2, 1), (0, 4, 2, 1), (6, 4, 2, 1), (1, 5, 2, 1), (5, 5, 2, 1),
    (2, 6, 4, 1), (3, 7, 2, 1),
  ]

  private func drawBox(_ box: CGRect, _ isTicked: Bool) {
    (isTicked ? look.accent : look.line).setFill()
    UIRectFill(box)
    guard isTicked else {
      look.box.setFill()
      return UIRectFill(box.insetBy(dx: 2, dy: 2))
    }
    look.onAccent.setFill()
    let pixel = 13.0 / 11.0
    for (x, y, width, height) in Self.tick {
      UIRectFill(
        CGRect(
          x: box.minX + 3.5 + x * pixel, y: box.minY + 4 + y * pixel, width: width * pixel,
          height: height * pixel))
    }
  }
}
