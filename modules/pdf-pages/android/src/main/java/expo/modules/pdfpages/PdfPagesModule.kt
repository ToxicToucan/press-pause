package expo.modules.pdfpages

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.math.min
import kotlin.math.roundToInt

internal fun openPdf(address: String) =
  PdfRenderer(ParcelFileDescriptor.open(fileAt(address), ParcelFileDescriptor.MODE_READ_ONLY))

internal fun fileAt(address: String) = File(requireNotNull(Uri.parse(address).path))

private fun drawCover(file: String, to: File) {
  // A locked one has no cover, and neither does one that is broken.
  val pdf = runCatching { openPdf(file) }.getOrNull() ?: return
  pdf.use {
    if (pdf.pageCount == 0) return
    pdf.openPage(0).use { page ->
      val scale = min(480f / page.width, 640f / page.height)
      val picture = Bitmap.createBitmap(
        (page.width * scale).roundToInt().coerceAtLeast(1),
        (page.height * scale).roundToInt().coerceAtLeast(1),
        Bitmap.Config.ARGB_8888,
      )
      picture.eraseColor(Color.WHITE)
      page.render(picture, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
      to.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, 80, it) }
    }
  }
}

/** Shows the PDFs of manuals and guides with Android's own reader. The same as on the iPhone, for src/components/guides. */
class PdfPagesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PdfPages")

    // Android finds words in a PDF only from version 15 on.
    Constant("canFind") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM }

    /** Draws the first page as a small picture. */
    AsyncFunction("cover") { file: String, to: String ->
      drawCover(file, fileAt(to))
    }

    /** Writes the website that is open as a PDF, the way Android prints one. Its words stay words. */
    AsyncFunction("savePage") { address: String, title: String, to: String, promise: Promise ->
      val page = openPage(appContext.currentActivity?.window?.decorView, address)
      if (page == null) promise.reject("PageGone", "That website isn't open.", null)
      else printPage(page, title, fileAt(to), promise)
    }.runOnQueue(Queues.MAIN)

    View(PdfPagesView::class) {
      Events("onPlace", "onFail", "onFind", "onTouch")

      Prop("file") { view: PdfPagesView, file: String -> view.file = file }
      Prop("startPage") { view: PdfPagesView, page: Int -> view.startPage = page }
      Prop("startWithin") { view: PdfPagesView, within: Double -> view.startWithin = within }
      OnViewDidUpdateProps { view: PdfPagesView -> view.open() }
      OnViewDestroys { view: PdfPagesView -> view.close() }

      /** The first page is 1. */
      AsyncFunction("go") { view: PdfPagesView, page: Int -> view.go(page) }
      AsyncFunction("zoom") { view: PdfPagesView, isIn: Boolean -> view.zoom(isIn) }
      AsyncFunction("turn") { view: PdfPagesView, isDown: Boolean -> view.turn(isDown) }

      /** Marks every place with these words and goes to the first one from here. Nothing clears them. */
      AsyncFunction("find") { view: PdfPagesView, words: String -> view.find(words) }

      /** The next place with the words, or the one before. */
      AsyncFunction("step") { view: PdfPagesView, isOn: Boolean -> view.step(isOn) }
    }
  }
}
