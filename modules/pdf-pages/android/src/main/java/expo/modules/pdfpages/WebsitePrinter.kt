package expo.modules.pdfpages

import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.LayoutAnswer
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentInfo
import android.print.WriteAnswer
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import expo.modules.kotlin.Promise
import java.io.File

/** The website on the screen with this address. The app shows one at a time. */
internal fun openPage(top: View?, address: String): WebView? {
  if (top is WebView && top.url == address) return top
  if (top !is ViewGroup) return null
  for (at in 0 until top.childCount) openPage(top.getChildAt(at), address)?.let { return it }
  return null
}

/** Paper of about the width of a phone, as on the iPhone, so the words are large enough to read on one. In 1/1000 inch. */
private val paper = PrintAttributes.Builder()
  .setMediaSize(PrintAttributes.MediaSize("guide", "Guide", 5833, 8264))
  .setMinMargins(PrintAttributes.Margins(306, 389, 306, 389))
  .setResolution(PrintAttributes.Resolution("guide", "Guide", 300, 300))
  .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
  .build()

internal fun printPage(page: WebView, title: String, to: File, promise: Promise) {
  val printer = page.createPrintDocumentAdapter(title)
  val file = ParcelFileDescriptor.open(
    to,
    ParcelFileDescriptor.MODE_CREATE or ParcelFileDescriptor.MODE_TRUNCATE or ParcelFileDescriptor.MODE_READ_WRITE,
  )
  fun end(problem: String?) {
    file.close()
    printer.onFinish()
    if (problem == null) promise.resolve(null) else promise.reject("PageEmpty", problem, null)
  }
  val writing = object : WriteAnswer() {
    override fun onWriteFinished(pages: Array<PageRange>) = end(null)
    override fun onWriteFailed(error: CharSequence?) = end(error?.toString() ?: "That website can't be printed.")
    override fun onWriteCancelled() = end("That website stopped printing.")
  }
  val measuring = object : LayoutAnswer() {
    override fun onLayoutFinished(info: PrintDocumentInfo, changed: Boolean) =
      printer.onWrite(arrayOf(PageRange.ALL_PAGES), file, CancellationSignal(), writing)

    override fun onLayoutFailed(error: CharSequence?) = end(error?.toString() ?: "That website has nothing to print.")
    override fun onLayoutCancelled() = end("That website stopped printing.")
  }
  printer.onStart()
  printer.onLayout(null, paper, CancellationSignal(), measuring, Bundle())
}
