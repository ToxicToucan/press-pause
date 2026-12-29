package expo.modules.noteeditor

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** The fonts and colors of the theme. Sizes have the phone's text size in them already. */
class NoteLook : Record {
  @Field val font: String = ""
  @Field val italicFont: String = ""

  /** Empty when the font has no bold. Its letters are then drawn twice, `boldShift` apart. */
  @Field val boldFont: String = ""
  @Field val titleFont: String = ""
  @Field val size: Double = 16.0
  @Field val lineHeight: Double = 23.0
  @Field val titleSize: Double = 22.0
  @Field val titleLineHeight: Double = 28.0
  @Field val headingSize: Double = 16.5
  @Field val headingLineHeight: Double = 22.0
  @Field val boldShift: Double = 1.0
  @Field val text: String = "#000000"
  @Field val muted: String = "#808080"
  @Field val link: String = "#0000ff"
  @Field val accent: String = "#0000ff"
  @Field val onAccent: String = "#ffffff"
  @Field val line: String = "#808080"
  @Field val box: String = "#ffffff"
  @Field val raised: String = "#d3d3d3"
  @Field val marked: String = "#ffff00"
  @Field val onMarked: String = "#000000"
}

/** What `looksOf` in src/domain/writing/markdown-edit.ts says about the text of that version. */
class NoteMarks : Record {
  @Field val version: Int = 0
  @Field val runs: List<Int> = emptyList()
}

/** The same as on the iPhone. src/components/writing/note-editor.tsx uses it. */
class NoteEditorModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NoteEditor")

    // The iPhone brings the keys up before the box is there. Android has no way to do that.
    Function("raiseKeys") { _: Boolean, _: Boolean -> }

    View(NoteEditorView::class) {
      Events("onWrite", "onSelect", "onTick", "onStart", "onEnd")

      Prop("startText") { view: NoteEditorView, text: String -> view.startText = text }
      Prop("startAt") { view: NoteEditorView, at: Int -> view.startAt = at }
      Prop("label") { view: NoteEditorView, label: String -> view.setLabel(label) }
      Prop("capitalizes") { view: NoteEditorView, isOn: Boolean -> view.capitalizes = isOn }
      Prop("corrects") { view: NoteEditorView, isOn: Boolean -> view.corrects = isOn }
      Prop("look") { view: NoteEditorView, look: NoteLook -> view.setLook(look) }
      Prop("marks") { view: NoteEditorView, marks: NoteMarks -> view.marks = marks }

      OnViewDidUpdateProps { view: NoteEditorView -> view.update() }

      AsyncFunction("change") { view: NoteEditorView, from: Int, to: Int, text: String, start: Int, end: Int ->
        view.change(from, to, text, start, end)
      }
      AsyncFunction("undoTyping") { view: NoteEditorView -> view.undoTyping() }
      AsyncFunction("putKeysAway") { view: NoteEditorView -> view.putKeysAway() }
      AsyncFunction("takeKeys") { view: NoteEditorView -> view.takeKeys() }
    }
  }
}
