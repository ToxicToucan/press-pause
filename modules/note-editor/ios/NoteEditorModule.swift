import ExpoModulesCore
import UIKit

/// The fonts and colors of the theme. Sizes have the phone's text size in them already.
struct NoteLook: Record {
  @Field var font: String = ""
  @Field var italicFont: String = ""
  /// Empty when the font has no bold. Its letters are then drawn twice, `boldShift` apart.
  @Field var boldFont: String = ""
  @Field var titleFont: String = ""
  @Field var size: Double = 16
  @Field var lineHeight: Double = 23
  @Field var titleSize: Double = 22
  @Field var titleLineHeight: Double = 28
  @Field var headingSize: Double = 16.5
  @Field var headingLineHeight: Double = 22
  @Field var boldShift: Double = 1
  @Field var text: UIColor = .black
  @Field var muted: UIColor = .gray
  @Field var link: UIColor = .blue
  @Field var accent: UIColor = .blue
  @Field var onAccent: UIColor = .white
  @Field var line: UIColor = .gray
  @Field var box: UIColor = .white
  @Field var raised: UIColor = .lightGray
  @Field var marked: UIColor = .yellow
  @Field var onMarked: UIColor = .black
  @Field var isDark: Bool = false
}

/// What `looksOf` in src/domain/writing/markdown-edit.ts says about the text of that version.
struct NoteMarks: Record {
  @Field var version: Int = 0
  @Field var runs: [Int] = []
}

public final class NoteEditorModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NoteEditor")

    // Not an async one: those of all modules wait for each other.
    Function("raiseKeys") { (isDark: Bool, capitalizes: Bool) in
      DispatchQueue.main.async { KeyHolder.shared.take(isDark: isDark, capitalizes: capitalizes) }
    }

    View(NoteEditorView.self) {
      Events("onWrite", "onSelect", "onTick", "onStart", "onEnd")

      Prop("startText") { (view: NoteEditorView, text: String) in view.startText = text }
      Prop("startAt") { (view: NoteEditorView, at: Int) in view.startAt = at }
      Prop("label") { (view: NoteEditorView, label: String) in view.textView.accessibilityLabel = label }
      Prop("capitalizes") { (view: NoteEditorView, isOn: Bool) in
        view.textView.autocapitalizationType = isOn ? .sentences : .none
      }
      Prop("corrects") { (view: NoteEditorView, isOn: Bool) in
        view.textView.autocorrectionType = isOn ? .yes : .no
      }
      Prop("look") { (view: NoteEditorView, look: NoteLook) in view.look = look }
      Prop("marks") { (view: NoteEditorView, marks: NoteMarks) in view.marks = marks }

      OnViewDidUpdateProps { (view: NoteEditorView) in view.update() }

      AsyncFunction("change") {
        (view: NoteEditorView, from: Int, to: Int, text: String, start: Int, end: Int) in
        view.change(from: from, to: to, text: text, start: start, end: end)
      }
      AsyncFunction("undoTyping") { (view: NoteEditorView) in view.undoTyping() }
      AsyncFunction("putKeysAway") { (view: NoteEditorView) in
        _ = view.textView.resignFirstResponder()
      }
      AsyncFunction("takeKeys") { (view: NoteEditorView) in
        _ = view.textView.becomeFirstResponder()
      }
    }
  }
}
