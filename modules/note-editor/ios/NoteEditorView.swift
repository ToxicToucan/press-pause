import ExpoModulesCore
import UIKit

/// A box for typing Markdown, where the signs only show on the line with the cursor, as in Obsidian.
///
/// The text itself is never changed for its looks: signs stay in it and are left out while drawing. What
/// each part looks like comes from JavaScript, so there is one reader of Markdown in the app.
final class NoteEditorView: ExpoView, UITextViewDelegate, NSLayoutManagerDelegate,
  UIGestureRecognizerDelegate
{
  let onWrite = EventDispatcher()
  let onSelect = EventDispatcher()
  let onTick = EventDispatcher()
  let onStart = EventDispatcher()
  let onEnd = EventDispatcher()

  var startText = ""
  /// Where the cursor starts. The keys come up by themselves.
  var startAt = 0
  var look = NoteLook() {
    didSet { isLookNew = true }
  }
  var marks = NoteMarks()

  let textView: UITextView
  private let storage = NSTextStorage()
  private let layout = NoteLayoutManager()
  private var styles = NoteStyles(NoteLook())
  private var isLookNew = true
  private var hasStarted = false
  private var hasFocused = false
  /// Goes up with every change, so marks for an older text are never drawn on a newer one.
  private var version = 0
  private var sent = ""
  private var lastSize = CGSize.zero

  required init(appContext: AppContext? = nil) {
    let container = NSTextContainer(size: CGSize(width: 0, height: CGFloat.greatestFiniteMagnitude))
    container.widthTracksTextView = true
    container.lineFragmentPadding = 0
    layout.addTextContainer(container)
    storage.addLayoutManager(layout)
    textView = UITextView(frame: .zero, textContainer: container)
    super.init(appContext: appContext)

    layout.delegate = self
    layout.allowsNonContiguousLayout = false
    textView.delegate = self
    textView.backgroundColor = .clear
    textView.textContainerInset = UIEdgeInsets(top: 0, left: 0, bottom: 16, right: 0)
    textView.alwaysBounceVertical = true
    // Only a finger that is dragged down into the keys takes them along, so scrolling keeps them up.
    textView.keyboardDismissMode = .interactive
    textView.autocapitalizationType = .sentences
    // Two dashes have to stay two dashes, or lists and lines stop working.
    textView.smartDashesType = .no
    textView.smartInsertDeleteType = .no
    // iOS would change the names of places and characters. A box that wants its help says so with `corrects`.
    textView.autocorrectionType = .no
    textView.spellCheckingType = .no
    // iOS would put the words it guesses in the text, where they would be read as written.
    if #available(iOS 17.0, *) { textView.inlinePredictionType = .no }
    addSubview(textView)

    let tap = UITapGestureRecognizer(target: self, action: #selector(tickBox))
    tap.delegate = self
    textView.addGestureRecognizer(tap)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    textView.frame = bounds
    guard bounds.size != lastSize else { return }
    lastSize = bounds.size
    // The keys took a part of the box. The line being written has to stay above them.
    if textView.isFirstResponder { showCursor() }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    focusOnce()
  }

  /// Brings the box up to date after JavaScript changed something about it.
  func update() {
    if isLookNew {
      isLookNew = false
      styles = NoteStyles(look)
      layout.look = look
      textView.tintColor = look.accent
      textView.keyboardAppearance = look.isDark ? .dark : .light
    }
    if !hasStarted {
      hasStarted = true
      sent = startText
      storage.setAttributedString(NSAttributedString(string: startText, attributes: styles.base))
      textView.typingAttributes = styles.base
    }
    draw()
    focusOnce()
  }

  /// Puts the cursor in the box, the first time it is on the screen.
  private func focusOnce() {
    guard hasStarted, !hasFocused, window != nil else { return }
    hasFocused = true
    // The box gets its size in this turn, and can only scroll to the cursor after that.
    DispatchQueue.main.async { [weak self] in
      guard let self, self.window != nil else { return }
      self.textView.selectedRange = NSRange(location: min(self.startAt, self.storage.length), length: 0)
      KeyHolder.shared.letGo()
      self.textView.becomeFirstResponder()
      self.showCursor()
    }
  }

  private func showCursor() {
    textView.layoutIfNeeded()
    guard let end = textView.selectedTextRange?.end else { return }
    let caret = textView.caretRect(for: end)
    if caret.origin.y.isFinite { textView.scrollRectToVisible(caret.insetBy(dx: 0, dy: -8), animated: false) }
  }

  // MARK: Writing

  func textViewDidChange(_ textView: UITextView) { tell() }

  func textViewDidChangeSelection(_ textView: UITextView) {
    prepareTyping()
    let range = textView.selectedRange
    onSelect(["start": range.location, "end": range.location + range.length, "version": version])
  }

  func textViewDidBeginEditing(_ textView: UITextView) { onStart([:]) }

  func textViewDidEndEditing(_ textView: UITextView) {
    tell()
    if !KeyHolder.shared.isTaking { onEnd([:]) }
  }

  /// The next letter looks like the one before it, so a word in bold is bold from its first moment and
  /// nothing has to change under the keyboard. What only a sign has is not passed on.
  private func prepareTyping() {
    guard textView.markedTextRange == nil else { return }
    let at = textView.selectedRange.location
    var next = styles.base
    if at > 0, at <= storage.length, (storage.string as NSString).character(at: at - 1) != 10 {
      let before = storage.attributes(at: at - 1, effectiveRange: nil)
      if before[.noteHidden] == nil, before[.noteFaded] == nil {
        next = before
      } else {
        // After a sign, only what the whole line has in common.
        for key: NSAttributedString.Key in [.font, .baselineOffset, .paragraphStyle] { next[key] = before[key] }
      }
    }
    // Setting it, even to the same, can make the keyboard lose the word it is on.
    if !(textView.typingAttributes as NSDictionary).isEqual(to: next) { textView.typingAttributes = next }
  }

  /// Tells JavaScript what the text and the cursor are now.
  private func tell() {
    let text = storage.string
    guard text != sent else { return }
    sent = text
    version += 1
    let range = textView.selectedRange
    onWrite([
      "text": text, "version": version, "start": range.location, "end": range.location + range.length,
    ])
  }

  /// Changes the text the way typing does, so Undo takes it back.
  func change(from: Int, to: Int, text: String, start: Int, end: Int) {
    let length = storage.length
    let first = min(max(from, 0), length)
    let last = min(max(to, first), length)
    guard
      let a = textView.position(from: textView.beginningOfDocument, offset: first),
      let b = textView.position(from: textView.beginningOfDocument, offset: last),
      let range = textView.textRange(from: a, to: b)
    else { return }
    if last > first || !text.isEmpty { textView.replace(range, withText: text) }
    let cursor = min(max(start, 0), storage.length)
    textView.selectedRange = NSRange(location: cursor, length: min(max(end, cursor), storage.length) - cursor)
    tell()
    showCursor()
  }

  func undoTyping() {
    guard let undo = textView.undoManager, undo.canUndo else { return }
    undo.undo()
    tell()
  }

  private static let listStart = try? NSRegularExpression(
    pattern: "^([ \\t]*)(?:([-*+][ \\t]+)(\\[[ xX]\\][ \\t]+)?|(\\d{1,9})([.)][ \\t]+))")
  private static let closers = try? NSRegularExpression(
    pattern: "^(?:\\*{1,3}|_{1,3}|~~|==|`|\\]\\])+$")

  /// Past the signs that only close what the cursor is in, or a new line would tear a pair apart.
  private func pastClosers(_ at: Int, in line: NSRange) -> Int {
    let all = storage.string as NSString
    let rest = all.substring(with: NSRange(location: at, length: NSMaxRange(line) - at))
      .trimmingCharacters(in: .newlines)
    let length = (rest as NSString).length
    guard length > 0, let first = rest.first,
      Self.closers?.firstMatch(in: rest, range: NSRange(location: 0, length: length)) != nil
    else { return at }
    let before = all.substring(with: NSRange(location: line.location, length: at - line.location))
    return before.contains(first == "]" ? "[[" : String(first)) ? at + length : at
  }

  /// Enter in a list starts the next line of it, and on an empty line it ends the list. The same as
  /// `pressEnter` in src/domain/writing/markdown-edit.ts.
  func textView(_ textView: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
    guard text == "\n", range.length == 0, textView.markedTextRange == nil else { return true }
    let all = storage.string as NSString
    let paragraph = all.paragraphRange(for: range)
    let at = pastClosers(range.location, in: paragraph)
    let line = all.substring(with: NSRange(location: paragraph.location, length: at - paragraph.location))
    let whole = line as NSString
    guard
      let match = Self.listStart?.firstMatch(in: line, range: NSRange(location: 0, length: whole.length))
    else {
      if at == range.location { return true }
      change(from: at, to: at, text: "\n", start: at + 1, end: at + 1)
      return false
    }
    let part = { (index: Int) -> String? in
      let found = match.range(at: index)
      return found.location == NSNotFound ? nil : whole.substring(with: found)
    }
    let isAtEnd = at == all.length || all.substring(with: NSRange(location: at, length: 1)) == "\n"
    if match.range.length == whole.length && isAtEnd {
      change(
        from: paragraph.location, to: at, text: "", start: paragraph.location, end: paragraph.location)
      return false
    }
    var next = "\n" + (part(1) ?? "")
    if let count = part(4).flatMap({ Int($0) }) {
      next += "\(count + 1)\(part(5) ?? ". ")"
    } else {
      next += (part(2) ?? "- ") + (part(3) == nil ? "" : "[ ] ")
    }
    let end = at + (next as NSString).length
    change(from: at, to: at, text: next, start: end, end: end)
    return false
  }

  // MARK: Looks

  /// Gives each line its looks, and leaves alone those that have them already.
  private func draw() {
    // Changing anything under a half-typed Japanese word would end it.
    guard marks.version == version, textView.markedTextRange == nil else { return }
    let wanted = styles.draw(storage.string, marks.runs)
    let text = storage.string as NSString
    var changed: [NSRange] = []
    var at = 0
    storage.beginEditing()
    while at < text.length {
      let range = text.paragraphRange(for: NSRange(location: at, length: 0))
      let next = wanted.attributedSubstring(from: range)
      if !next.isEqual(to: storage.attributedSubstring(from: range)) {
        next.enumerateAttributes(in: NSRange(location: 0, length: next.length)) { attributes, part, _ in
          let place = NSRange(location: range.location + part.location, length: part.length)
          // The rest of the line stays as it is, also for the keyboard.
          guard !next.attributedSubstring(from: part).isEqual(to: storage.attributedSubstring(from: place))
          else { return }
          storage.setAttributes(attributes, range: place)
          changed.append(place)
        }
      }
      at = NSMaxRange(range)
    }
    storage.endEditing()
    for range in changed {
      layout.invalidateGlyphs(forCharacterRange: range, changeInLength: 0, actualCharacterRange: nil)
      layout.invalidateLayout(forCharacterRange: range, actualCharacterRange: nil)
    }
    if !changed.isEmpty {
      prepareTyping()
      textView.setNeedsDisplay()
    }
  }

  func layoutManager(
    _ layoutManager: NSLayoutManager,
    shouldGenerateGlyphs glyphs: UnsafePointer<CGGlyph>,
    properties: UnsafePointer<NSLayoutManager.GlyphProperty>,
    characterIndexes: UnsafePointer<Int>,
    font: UIFont,
    forGlyphRange glyphRange: NSRange
  ) -> Int {
    var next = Array(UnsafeBufferPointer(start: properties, count: glyphRange.length))
    var isChanged = false
    for index in 0..<glyphRange.length {
      let character = characterIndexes[index]
      guard character < storage.length,
        storage.attribute(.noteHidden, at: character, effectiveRange: nil) != nil
      else { continue }
      isChanged = true
      // Letters without a width. Taken out altogether, they would take the room between two lines along.
      next[index] = .controlCharacter
    }
    guard isChanged else { return 0 }
    next.withUnsafeBufferPointer { buffer in
      guard let start = buffer.baseAddress else { return }
      layoutManager.setGlyphs(
        glyphs, properties: start, characterIndexes: characterIndexes, font: font, forGlyphRange: glyphRange)
    }
    return glyphRange.length
  }

  func layoutManager(
    _ layoutManager: NSLayoutManager, shouldUse action: NSLayoutManager.ControlCharacterAction,
    forControlCharacterAt charIndex: Int
  ) -> NSLayoutManager.ControlCharacterAction {
    guard charIndex < storage.length,
      storage.attribute(.noteHidden, at: charIndex, effectiveRange: nil) != nil
    else { return action }
    return .zeroAdvancement
  }

  // MARK: Boxes to tick

  /// The start of the line whose box is there.
  private func line(at point: CGPoint) -> Int? {
    guard storage.length > 0 else { return nil }
    let inset = textView.textContainerInset
    let place = CGPoint(x: max(0, point.x - inset.left), y: point.y - inset.top)
    let glyph = layout.glyphIndex(for: place, in: textView.textContainer)
    guard glyph < layout.numberOfGlyphs,
      layout.lineFragmentRect(forGlyphAt: glyph, effectiveRange: nil).contains(
        CGPoint(x: 1, y: place.y))
    else { return nil }
    let character = layout.characterIndexForGlyph(at: glyph)
    let paragraph = (storage.string as NSString).paragraphRange(
      for: NSRange(location: min(character, storage.length - 1), length: 0))
    guard paragraph.length > 0,
      let sign = storage.attribute(.noteSign, at: paragraph.location, effectiveRange: nil) as? NoteSign,
      sign.kind == .box || sign.kind == .ticked, place.x < sign.left + NoteStyles.signWidth
    else { return nil }
    return paragraph.location
  }

  func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
    line(at: touch.location(in: textView)) != nil
  }

  /// The tap that would move the cursor waits, and only while the finger is on a box.
  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer
  ) -> Bool {
    other.view === textView && !(other is UIPanGestureRecognizer)
  }

  @objc private func tickBox(_ tap: UITapGestureRecognizer) {
    if let line = line(at: tap.location(in: textView)) { onTick(["from": line]) }
  }
}
