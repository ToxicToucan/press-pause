package expo.modules.noteeditor

import android.content.Context
import android.content.res.ColorStateList
import android.os.Build
import android.text.Editable
import android.text.InputFilter
import android.text.InputType
import android.text.Spanned
import android.text.TextWatcher
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.core.widget.TextViewCompat
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs

/**
 * A box for typing Markdown, where the signs only show on the line with the cursor, as in Obsidian.
 *
 * The text itself is never changed for its looks: signs stay in it and are left out while drawing. What each part
 * looks like comes from JavaScript, so there is one reader of Markdown in the app.
 */
class NoteEditorView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onWrite by EventDispatcher<Map<String, Any>>()
  private val onSelect by EventDispatcher<Map<String, Any>>()
  private val onTick by EventDispatcher<Map<String, Any>>()
  private val onStart by EventDispatcher<Map<String, Any>>()
  private val onEnd by EventDispatcher<Map<String, Any>>()

  var startText = ""
  var startAt = 0
  var capitalizes = true
  var corrects = false
  var marks = NoteMarks()

  private val box = Box(context)
  private var styles: NoteStyles? = null
  private var hasStarted = false
  private var hasFocused = false

  /** Goes up with every change, so marks for an older text are never drawn on a newer one. */
  private var version = 0
  private var sent = ""

  init {
    addView(box, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun setLabel(label: String) {
    box.contentDescription = null
    // A description would be read in place of the words, so the name goes where a label belongs.
    box.accessibilityDelegate = object : AccessibilityDelegate() {
      override fun onInitializeAccessibilityNodeInfo(
        host: android.view.View, info: android.view.accessibility.AccessibilityNodeInfo,
      ) {
        super.onInitializeAccessibilityNodeInfo(host, info)
        info.hintText = label
      }
    }
  }

  fun setLook(look: NoteLook) {
    val next = NoteStyles(context, look)
    styles = next
    box.dress(next)
    box.text?.let(next::clear)
  }

  /** Brings the box up to date after JavaScript changed something about it. */
  fun update() {
    box.setKeys(capitalizes, corrects)
    if (!hasStarted) {
      hasStarted = true
      sent = startText
      box.isTelling = false
      box.setText(startText)
      box.setSelection(startAt.coerceIn(0, box.length()))
      box.isTelling = true
    }
    draw()
    focusOnce()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    focusOnce()
  }

  /** The keys come only to a window that is in front, which one that just opened isn't yet. */
  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (hasWindowFocus && !hasFocused) focusOnce()
  }

  private fun focusOnce() {
    if (!hasStarted || hasFocused || !isAttachedToWindow || !hasWindowFocus()) return
    hasFocused = true
    post { takeKeys() }
  }

  fun takeKeys() {
    box.requestFocus()
    keys().showSoftInput(box, 0)
  }

  fun putKeysAway() {
    keys().hideSoftInputFromWindow(windowToken, 0)
    box.clearFocus()
  }

  private fun keys() = context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager

  // Writing

  /** Tells JavaScript what the text and the cursor are now. */
  private fun tell() {
    val text = box.text.toString()
    if (text == sent) return
    sent = text
    version += 1
    onWrite(
      mapOf("text" to text, "version" to version, "start" to box.selectionStart, "end" to box.selectionEnd))
  }

  /** Changes the text the way typing does, so Undo takes it back. */
  fun change(from: Int, to: Int, text: String, start: Int, end: Int) {
    val all = box.text ?: return
    val first = from.coerceIn(0, all.length)
    val last = to.coerceIn(first, all.length)
    box.isTelling = false
    box.takesAsIs = true
    all.replace(first, last, text)
    val cursor = start.coerceIn(0, all.length)
    box.setSelection(cursor, end.coerceIn(cursor, all.length))
    box.takesAsIs = false
    box.isTelling = true
    tell()
  }

  fun undoTyping() {
    box.onTextContextMenuItem(android.R.id.undo)
  }

  private fun draw() {
    val text = box.text ?: return
    if (marks.version == version) styles?.draw(text, marks.runs)
  }

  /**
   * Enter in a list starts the next line of it, and on an empty line it ends the list. The same as `pressEnter` in
   * src/domain/writing/markdown-edit.ts. Null for an Enter like any other.
   */
  private fun pressEnter(all: CharSequence, cursor: Int): CharSequence? {
    val lineStart = all.lastIndexOf('\n', cursor - 1).let { if (cursor == 0) 0 else it + 1 }
    val lineEnd = all.indexOf('\n', cursor).let { if (it < 0) all.length else it }
    val at = pastClosers(all, lineStart, cursor, lineEnd)
    val line = all.substring(lineStart, at)
    val list = listStart.find(line)
    if (list == null) {
      if (at == cursor) return null
      post { change(at, at, "\n", at + 1, at + 1) }
      return ""
    }
    if (list.value.length == line.length && at == lineEnd) {
      post { change(lineStart, at, "", lineStart, lineStart) }
      return ""
    }
    val (indent, bullet, tick, count, after) = list.destructured
    val next = "\n$indent" + if (count.isNotEmpty()) {
      "${count.toLong() + 1}$after"
    } else {
      bullet.ifEmpty { "- " } + if (tick.isEmpty()) "" else "[ ] "
    }
    if (at == cursor) return next
    post { change(at, at, next, at + next.length, at + next.length) }
    return ""
  }

  /** Past the signs that only close what the cursor is in, or a new line would tear a pair apart. */
  private fun pastClosers(all: CharSequence, lineStart: Int, cursor: Int, lineEnd: Int): Int {
    val rest = all.substring(cursor, lineEnd)
    if (!closers.matches(rest)) return cursor
    val opener = if (rest[0] == ']') "[[" else rest.take(1)
    return if (all.substring(lineStart, cursor).contains(opener)) lineEnd else cursor
  }

  private companion object {
    val listStart = Regex("""^([ \t]*)(?:([-*+][ \t]+)(\[[ xX]][ \t]+)?|(\d{1,9})([.)][ \t]+))""")
    val closers = Regex("""^(?:\*{1,3}|_{1,3}|~~|==|`|]])+$""")
  }

  private inner class Box(context: Context) : EditText(context) {
    var isTelling = true

    /** While the app itself changes the text. */
    var takesAsIs = false

    /** The line whose box the finger is on. */
    private var touched: Int? = null
    private var startX = 0f
    private var startY = 0f

    init {
      background = null
      gravity = Gravity.TOP or Gravity.START
      setPadding(0, 0, 0, (16 * resources.displayMetrics.density).toInt())
      includeFontPadding = false
      imeOptions = EditorInfo.IME_FLAG_NO_EXTRACT_UI or EditorInfo.IME_FLAG_NO_FULLSCREEN
      if (Build.VERSION.SDK_INT >= 26) importantForAutofill = IMPORTANT_FOR_AUTOFILL_NO
      filters = arrayOf(InputFilter { typed, from, to, all, start, end ->
        if (takesAsIs || !isTelling || start != end || to - from != 1 || typed[from] != '\n') null
        else pressEnter(all, start)
      })
      addTextChangedListener(object : TextWatcher {
        override fun afterTextChanged(all: Editable) {
          if (isTelling) tell()
        }

        override fun beforeTextChanged(all: CharSequence, start: Int, count: Int, after: Int) = Unit
        override fun onTextChanged(all: CharSequence, start: Int, before: Int, count: Int) = Unit
      })
      setOnFocusChangeListener { _, hasFocus ->
        if (hasFocus) {
          onStart(emptyMap())
        } else {
          tell()
          onEnd(emptyMap())
        }
      }
    }

    fun setKeys(capitalizes: Boolean, corrects: Boolean) {
      var next = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
      if (capitalizes) next = next or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      if (corrects) next = next or InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
      if (next != inputType) inputType = next
    }

    fun dress(styles: NoteStyles) {
      typeface = styles.plain
      setTextSize(TypedValue.COMPLEX_UNIT_PX, styles.size)
      TextViewCompat.setLineHeight(this, styles.lineHeight)
      setTextColor(styles.text)
      highlightColor = (styles.accent and 0xffffff) or 0x55000000
      if (Build.VERSION.SDK_INT >= 29) {
        textCursorDrawable?.mutate()?.let {
          it.setTint(styles.accent)
          textCursorDrawable = it
        }
        for (handle in listOf(textSelectHandle, textSelectHandleLeft, textSelectHandleRight)) {
          handle?.setTintList(ColorStateList.valueOf(styles.accent))
        }
      }
    }

    override fun onSelectionChanged(start: Int, end: Int) {
      super.onSelectionChanged(start, end)
      // Also called while the box is still being made, when it isn't telling yet. While typing, the text itself
      // comes right after.
      if (!isTelling || text.toString() != sent) return
      onSelect(mapOf("start" to start, "end" to end, "version" to version))
    }

    /** The start of the line whose box to tick is there. */
    private fun lineAt(x: Float, y: Float): Int? {
      val layout = layout ?: return null
      val text = text ?: return null
      val down = (y + scrollY - totalPaddingTop).toInt()
      if (down < 0 || down > layout.height) return null
      val at = layout.getLineStart(layout.getLineForVertical(down))
      val sign = text.getSpans(at, at + 1, SignSpan::class.java)
        .firstOrNull { it.isBox && x - totalPaddingLeft < it.left + it.wide } ?: return null
      return text.lastIndexOf('\n', text.getSpanStart(sign) - 1).takeIf { text.getSpanStart(sign) > 0 }?.plus(1) ?: 0
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          touched = lineAt(event.x, event.y)
          startX = event.x
          startY = event.y
        }
        MotionEvent.ACTION_UP -> touched?.let { line ->
          touched = null
          val slop = ViewConfiguration.get(context).scaledTouchSlop
          if (abs(event.x - startX) <= slop && abs(event.y - startY) <= slop) {
            onTick(mapOf("from" to line))
            // The tap that would move the cursor there doesn't happen.
            event.action = MotionEvent.ACTION_CANCEL
          }
        }
      }
      return super.onTouchEvent(event)
    }
  }
}
