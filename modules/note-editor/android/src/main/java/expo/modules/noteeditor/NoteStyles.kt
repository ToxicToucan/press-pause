package expo.modules.noteeditor

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.Spannable
import android.text.Spanned
import android.text.TextPaint
import android.text.style.CharacterStyle
import android.text.style.LeadingMarginSpan
import android.text.style.LineHeightSpan
import android.text.style.MetricAffectingSpan
import android.text.style.ReplacementSpan
import com.facebook.react.common.assets.ReactFontManager

/** Everything this file puts on the text, so it can be told from what the keyboard puts there. */
internal interface NoteSpan

/** Turns the numbers of `looksOf` into spans. The numbers are those of `looks` there. */
internal class NoteStyles(private val context: Context, look: NoteLook) {
  private val dot = context.resources.displayMetrics.density
  private fun px(size: Double) = (size * dot).toFloat()

  val plain = font(look.font)
  private val bold = look.boldFont.ifEmpty { null }?.let(::font)
  private val italic = font(look.italicFont)
  private val title = font(look.titleFont)
  val size = px(look.size)
  val lineHeight = px(look.lineHeight).toInt()
  private val titleSize = px(look.titleSize)
  private val titleHeight = px(look.titleLineHeight).toInt()
  private val headingSize = px(look.headingSize)
  private val headingHeight = px(look.headingLineHeight).toInt()
  private val shift = px(look.boldShift)

  val text = color(look.text)
  val accent = color(look.accent)
  private val muted = color(look.muted)
  private val link = color(look.link)
  private val raised = color(look.raised)
  private val marked = color(look.marked)
  private val onMarked = color(look.onMarked)
  private val signs = SignColors(color(look.accent), color(look.onAccent), color(look.line), color(look.box), dot)

  /** expo-font gives its fonts to React Native, by the names the theme has. */
  private fun font(name: String): Typeface =
    ReactFontManager.getInstance().getTypeface(name, Typeface.NORMAL, context.assets)

  private fun color(said: String) = runCatching { Color.parseColor(said) }.getOrDefault(Color.GRAY)

  private data class Wish(val from: Int, val to: Int, val look: Int, val left: Int)

  /** What is on the text now. */
  private var now = mapOf<Wish, List<NoteSpan>>()

  /** Takes off everything this file put on the text. */
  fun clear(all: Spannable) {
    all.getSpans(0, all.length, NoteSpan::class.java).forEach(all::removeSpan)
    now = emptyMap()
  }

  /** Gives each part its looks, and leaves alone what has them already: each change makes Android lay out again. */
  fun draw(all: Spannable, runs: List<Int>) {
    val string = all.toString()
    val wishes = mutableListOf<Wish>()
    val indents = mutableMapOf<Int, Int>()
    for (index in 0..runs.size - 4 step 4) {
      val (from, to, look, level) = runs.subList(index, index + 4)
      if (from < 0 || from >= to || to > string.length) continue
      val isLine = look in 1..3 || look == 12 || look == 18
      val start = if (from == 0) 0 else string.lastIndexOf('\n', from - 1) + 1
      val end = string.indexOf('\n', from).let { if (it < 0) string.length else it + 1 }
      if (look == 18) indents[start] = maxOf(0, level - 1) * (20 * dot).toInt()
      val left = indents[start] ?: 0
      // The room before a sign belongs to its whole line.
      if (look in 13..15) wishes += Wish(start, end, 18, left)
      if (look == 18 && wishes.any { it.look == 18 && it.from == start }) continue
      wishes += if (isLine) Wish(start, end, look, left) else Wish(from, to, look, left)
    }
    val wanted = wishes.toSet()
    val kept = now.filter { (wish, spans) ->
      wish in wanted && spans.all { all.getSpanStart(it) == wish.from && all.getSpanEnd(it) == wish.to }
    }
    for ((wish, spans) in now) if (wish !in kept) spans.forEach(all::removeSpan)
    now = kept + wanted.filter { it !in kept }.associateWith { wish ->
      spansFor(wish).onEach {
        // What a sign shows goes over what its words have.
        val order = if (wish.look == 11) 0 else if (wish.look in 1..3) 2 else 1
        val flags = Spanned.SPAN_EXCLUSIVE_EXCLUSIVE or (order shl Spanned.SPAN_PRIORITY_SHIFT)
        all.setSpan(it, wish.from, wish.to, flags)
      }
    }
  }

  /**
   * What Android needs for one look, such as bold or a box to tick. The numbers come from `looks` in
   * src/domain/writing/markdown-edit.ts.
   */
  private fun spansFor(wish: Wish): List<NoteSpan> = when (wish.look) {
    1 -> listOf(FontSpan(title, titleSize, text), HeightSpan(titleHeight, if (wish.from > 0) (8 * dot).toInt() else 0))
    2, 3 -> listOf(
      FontSpan(title, headingSize, if (wish.look == 2) link else text),
      HeightSpan(headingHeight, if (wish.from > 0) (8 * dot).toInt() else 0),
    )
    4 -> listOf(if (bold != null) FontSpan(bold) else PaintSpan { it.setShadowLayer(0.01f, shift, 0f, it.color) })
    5 -> listOf(FontSpan(italic))
    6 -> listOf(PaintSpan { it.isStrikeThruText = true })
    7 -> listOf(PaintSpan { it.bgColor = raised })
    8 -> listOf(PaintSpan { it.bgColor = marked; it.color = onMarked })
    9 -> listOf(PaintSpan { it.color = link; it.isUnderlineText = true })
    10 -> listOf(HiddenSpan())
    11 -> listOf(PaintSpan {
      it.color = muted
      it.bgColor = 0
      it.isUnderlineText = false
      it.isStrikeThruText = false
      it.clearShadowLayer()
    })
    12 -> listOf(PaintSpan { it.color = muted }, BarSpan(accent, dot))
    13, 14, 15 -> listOf(SignSpan(wish.look, wish.left, signs))
    16 -> listOf(PaintSpan { it.color = muted; it.isStrikeThruText = true })
    17 -> listOf(RuleSpan(signs.line, dot))
    18 -> listOf(IndentSpan(wish.left, wish.left + signs.wide))
    else -> emptyList()
  }
}

/** Bold is drawn by itself. The font of a heading stays as it is. */
private class FontSpan(private val font: Typeface, private val size: Float = 0f, private val ink: Int = 0) :
  MetricAffectingSpan(), NoteSpan {
  private fun set(paint: TextPaint) {
    paint.typeface = font
    if (size > 0) paint.textSize = size
  }

  override fun updateMeasureState(paint: TextPaint) = set(paint)

  override fun updateDrawState(paint: TextPaint) {
    set(paint)
    if (ink != 0) paint.color = ink
  }
}

private class PaintSpan(private val set: (TextPaint) -> Unit) : CharacterStyle(), NoteSpan {
  override fun updateDrawState(paint: TextPaint) = set(paint)
}

/** Letters in the middle of a line of this height, with room before the line. */
private class HeightSpan(private val height: Int, private val before: Int) : LineHeightSpan, NoteSpan {
  override fun chooseHeight(
    text: CharSequence, start: Int, end: Int, spanStartV: Int, lineHeight: Int, metrics: Paint.FontMetricsInt,
  ) {
    val spare = height - (metrics.descent - metrics.ascent)
    metrics.descent += spare / 2
    metrics.ascent = metrics.descent - height
    if (start == (text as Spanned).getSpanStart(this)) metrics.ascent -= before
    metrics.top = metrics.ascent
    metrics.bottom = metrics.descent
  }
}

private class IndentSpan(private val first: Int, private val rest: Int) :
  LeadingMarginSpan.Standard(first, rest), NoteSpan

/** Beside a quote. */
private class BarSpan(private val ink: Int, private val dot: Float) : LeadingMarginSpan, NoteSpan {
  override fun getLeadingMargin(isFirst: Boolean) = (18 * dot).toInt()

  override fun drawLeadingMargin(
    canvas: Canvas, paint: Paint, x: Int, direction: Int, top: Int, baseline: Int, bottom: Int, text: CharSequence,
    start: Int, end: Int, isFirst: Boolean, layout: Layout?,
  ) = canvas.fill(x.toFloat(), top.toFloat(), 4 * dot, (bottom - top).toFloat(), ink)
}

/** Left out while drawing, and still in the text. */
private class HiddenSpan : ReplacementSpan(), NoteSpan {
  override fun getSize(paint: Paint, text: CharSequence, start: Int, end: Int, metrics: Paint.FontMetricsInt?): Int {
    paint.getFontMetricsInt(metrics)
    return 0
  }

  override fun draw(
    canvas: Canvas, text: CharSequence, start: Int, end: Int, x: Float, top: Int, y: Int, bottom: Int, paint: Paint,
  ) = Unit
}

/** A line across the page. */
private class RuleSpan(private val ink: Int, private val dot: Float) : ReplacementSpan(), NoteSpan {
  override fun getSize(paint: Paint, text: CharSequence, start: Int, end: Int, metrics: Paint.FontMetricsInt?): Int {
    paint.getFontMetricsInt(metrics)
    return 0
  }

  override fun draw(
    canvas: Canvas, text: CharSequence, start: Int, end: Int, x: Float, top: Int, y: Int, bottom: Int, paint: Paint,
  ) = canvas.fill(x, (top + bottom) / 2f - dot, canvas.width.toFloat(), 2 * dot, ink)
}

internal class SignColors(val accent: Int, val onAccent: Int, val line: Int, val box: Int, val dot: Float) {
  /** A box and the room after it, as on the page to read. */
  val wide = (30 * dot).toInt()
}

/** The box or dot that stands where a sign is left out. */
internal class SignSpan(private val look: Int, val left: Int, private val colors: SignColors) :
  ReplacementSpan(), NoteSpan {
  val isBox get() = look != 15
  val wide get() = colors.wide

  override fun getSize(paint: Paint, text: CharSequence, start: Int, end: Int, metrics: Paint.FontMetricsInt?): Int {
    paint.getFontMetricsInt(metrics)
    return wide
  }

  override fun draw(
    canvas: Canvas, text: CharSequence, start: Int, end: Int, x: Float, top: Int, y: Int, bottom: Int, paint: Paint,
  ) {
    val dot = colors.dot
    val middle = (top + bottom) / 2f
    if (!isBox) return canvas.fill(x + 7 * dot, middle - 3 * dot, 6 * dot, 6 * dot, colors.accent)
    val isTicked = look == 14
    canvas.fill(x, middle - 10 * dot, 20 * dot, 20 * dot, if (isTicked) colors.accent else colors.line)
    if (!isTicked) return canvas.fill(x + 2 * dot, middle - 8 * dot, 16 * dot, 16 * dot, colors.box)
    val pixel = 13f / 11f * dot
    for ((across, down, width) in tick) {
      canvas.fill(
        x + 3.5f * dot + across * pixel, middle - 6 * dot + down * pixel, width * pixel, pixel, colors.onAccent)
    }
  }

  private companion object {
    /** The tick of the app, on a grid of 11 by 10: left, top and width. */
    val tick = listOf(
      Triple(9, 1, 2), Triple(8, 2, 2), Triple(7, 3, 2), Triple(0, 4, 2), Triple(6, 4, 2), Triple(1, 5, 2),
      Triple(5, 5, 2), Triple(2, 6, 4), Triple(3, 7, 2),
    )
  }
}

private val brush = Paint()

private fun Canvas.fill(x: Float, y: Float, width: Float, height: Float, ink: Int) {
  brush.color = ink
  drawRect(x, y, x + width, y + height, brush)
}
