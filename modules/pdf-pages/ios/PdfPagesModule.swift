import ExpoModulesCore
import PDFKit
import UIKit
import WebKit

/// Shows the PDFs of manuals and guides with iOS's own PDFKit.
public final class PdfPagesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PdfPages")

    /// Draws the first page as a small picture. It runs beside the app, because a scan can take a while.
    AsyncFunction("cover") { (file: URL, to: URL) in
      guard let document = PDFDocument(url: file), !document.isLocked, let page = document.page(at: 0) else {
        return
      }
      let picture = page.thumbnail(of: CGSize(width: 480, height: 640), for: .cropBox)
      try picture.jpegData(compressionQuality: 0.8)?.write(to: to, options: .atomic)
    }

    /// Writes the website that is open as a PDF, the way iOS prints one. Its words stay words.
    AsyncFunction("savePage") { (address: String, title: String, to: URL) in
      guard let page = Self.openPage(address) else {
        throw Exception(name: "PageGone", description: "That website isn't open.")
      }
      let paper = GuidePaper()
      paper.addPrintFormatter(page.viewPrintFormatter(), startingAtPageAt: 0)
      let count = paper.numberOfPages
      guard count > 0 else {
        throw Exception(name: "PageEmpty", description: "That website has nothing to print.")
      }
      UIGraphicsBeginPDFContextToFile(to.path, paper.paperRect, [kCGPDFContextTitle as String: title])
      paper.prepare(forDrawingPages: NSRange(location: 0, length: count))
      for number in 0..<count {
        UIGraphicsBeginPDFPage()
        paper.drawPage(at: number, in: paper.paperRect)
      }
      UIGraphicsEndPDFContext()
    }.runOnQueue(.main)

    View(PdfPagesView.self) {
      Events("onPlace", "onFail", "onFind", "onTouch")

      Prop("file") { (view: PdfPagesView, file: URL) in
        view.file = file
      }
      Prop("startPage") { (view: PdfPagesView, page: Int) in
        view.startPage = page
      }
      Prop("startWithin") { (view: PdfPagesView, within: Double) in
        view.startWithin = within
      }
      OnViewDidUpdateProps { (view: PdfPagesView) in
        view.open()
      }

      /// The first page is 1.
      AsyncFunction("go") { (view: PdfPagesView, page: Int) in
        view.go(to: page, within: 0)
      }
      AsyncFunction("zoom") { (view: PdfPagesView, isIn: Bool) in
        view.zoom(isIn)
      }
      /// Almost a screen further, or back.
      AsyncFunction("turn") { (view: PdfPagesView, isDown: Bool) in
        view.turn(isDown)
      }
      /// Marks every place with these words and goes to the first one from here. Nothing clears them.
      AsyncFunction("find") { (view: PdfPagesView, words: String) in
        view.find(words)
      }
      /// The next place with the words, or the one before.
      AsyncFunction("step") { (view: PdfPagesView, isOn: Bool) in
        view.step(isOn)
      }
    }
  }
}

extension PdfPagesModule {
  /// The website on the screen with this address. The app shows one at a time.
  fileprivate static func openPage(_ address: String) -> WKWebView? {
    var views: [UIView] = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
    while let view = views.popLast() {
      if let page = view as? WKWebView, page.url?.absoluteString == address { return page }
      views.append(contentsOf: view.subviews)
    }
    return nil
  }
}

/// Paper of about the width of a phone, so the words are large enough to read on one.
private final class GuidePaper: UIPrintPageRenderer {
  override var paperRect: CGRect { CGRect(x: 0, y: 0, width: 420, height: 595) }
  override var printableRect: CGRect { paperRect.insetBy(dx: 22, dy: 28) }
}

/// All pages under each other. iOS does the scrolling, pinching and double taps itself.
final class PdfPagesView: ExpoView, UIGestureRecognizerDelegate, PDFDocumentDelegate {
  var file: URL?
  var startPage = 1
  /// How far into that page the top of the screen was, as a part of its height. Less than 0 is above it.
  var startWithin = 0.0

  private let onPlace = EventDispatcher()
  private let onFail = EventDispatcher()
  private let onFind = EventDispatcher()
  private let onTouch = EventDispatcher()
  private let pages = PDFView()
  private var opened: URL?
  private var laidOut = CGSize.zero
  private weak var scroller: UIScrollView?
  private var scrolling: NSKeyValueObservation?
  private var waiting: DispatchWorkItem?
  private var found: [PDFSelection] = []
  private var foundAt = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    pages.backgroundColor = .clear
    pages.displayMode = .singlePageContinuous
    pages.displayDirection = .vertical
    pages.autoScales = true
    addSubview(pages)
    let tap = UITapGestureRecognizer(target: self, action: #selector(tapped))
    tap.delegate = self
    pages.addGestureRecognizer(tap)
  }

  deinit {
    scrolling?.invalidate()
    waiting?.cancel()
  }

  /// Reads the file beside the app, or a large scan would hold everything up.
  func open() {
    guard let file, file != opened else { return }
    opened = file
    DispatchQueue.global(qos: .userInitiated).async { [weak self] in
      let document = PDFDocument(url: file)
      let canRead = document.map { !$0.isLocked && $0.pageCount > 0 } ?? false
      DispatchQueue.main.async {
        guard let self, self.opened == file else { return }
        guard canRead, let document else {
          self.onFail()
          return
        }
        document.delegate = self
        self.pages.document = document
        self.laidOut = .zero
        self.setNeedsLayout()
        self.layoutIfNeeded()
      }
    }
  }

  /// Goes to a page, and a part of its height into it.
  func go(to number: Int, within: Double) {
    guard let document = pages.document,
      let page = document.page(at: min(max(number, 1), document.pageCount) - 1)
    else { return }
    let bounds = page.bounds(for: pages.displayBox)
    let top = CGPoint(x: bounds.minX, y: bounds.maxY - within * bounds.height)
    pages.go(to: PDFDestination(page: page, at: top))
  }

  func zoom(_ isIn: Bool) {
    let wanted = pages.scaleFactor * (isIn ? 1.35 : 1 / 1.35)
    pages.scaleFactor = min(max(wanted, pages.minScaleFactor), pages.maxScaleFactor)
  }

  /// The last lines stay in view at the other end, so nobody loses the thread.
  func turn(_ isDown: Bool) {
    guard let scroller else { return }
    let room = scroller.bounds.height
    let inset = scroller.adjustedContentInset
    let end = max(-inset.top, scroller.contentSize.height + inset.bottom - room)
    let wanted = scroller.contentOffset.y + room * (isDown ? 0.85 : -0.85)
    let place = CGPoint(x: scroller.contentOffset.x, y: min(max(wanted, -inset.top), end))
    scroller.setContentOffset(place, animated: !UIAccessibility.isReduceMotionEnabled)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    guard bounds.size != laidOut, bounds.width > 0 else {
      pages.frame = bounds
      return
    }
    // The room changed, such as on an iPhone Duo that opens. The same spot stays on top.
    let isFirst = laidOut == .zero
    let place = isFirst ? nil : self.place()
    pages.frame = bounds
    guard pages.document != nil else { return }
    laidOut = bounds.size
    pages.autoScales = true
    pages.layoutDocumentView()
    let fits = pages.scaleFactorForSizeToFit
    pages.minScaleFactor = fits
    pages.maxScaleFactor = max(4, fits * 6)
    pages.scaleFactor = fits
    go(to: place?.page ?? startPage, within: place?.within ?? startWithin)
    if isFirst { listen() }
  }

  /// The scroll view is inside of PDFKit's own, so it is looked for once the pages are there.
  private func listen() {
    var views: [UIView] = pages.subviews
    while let view = views.popLast() {
      if let scroll = view as? UIScrollView {
        scroll.scrollsToTop = false
        scroller = scroll
        scrolling = scroll.observe(\.contentOffset) { [weak self] _, _ in self?.tellSoon() }
        break
      }
      views.append(contentsOf: view.subviews)
    }
    tell()
  }

  /// Four times a second is enough, however fast the pages move.
  private func tellSoon() {
    guard waiting == nil else { return }
    let work = DispatchWorkItem { [weak self] in
      self?.waiting = nil
      self?.tell()
    }
    waiting = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.25, execute: work)
  }

  /// The page in view, and how far into it the top of the view is. This is what is remembered.
  private func place() -> (page: Int, within: Double)? {
    guard let page = pages.currentPage, let document = pages.document else { return nil }
    let bounds = page.bounds(for: pages.displayBox)
    let top = pages.convert(CGPoint(x: pages.bounds.midX, y: 0), to: page)
    let within = bounds.height > 0 ? (bounds.maxY - top.y) / bounds.height : 0
    return (document.index(for: page) + 1, min(max(Double(within), -1), 1))
  }

  private func tell() {
    guard let place = place(), let document = pages.document else { return }
    onPlace(["page": place.page, "within": place.within, "of": document.pageCount])
  }

  // MARK: - Finding

  /// iOS looks through the PDF by itself, and calls the two functions below with what it finds.
  func find(_ words: String) {
    guard let document = pages.document else { return }
    document.cancelFindString()
    found = []
    foundAt = 0
    pages.highlightedSelections = nil
    pages.clearSelection()
    if !words.isEmpty { document.beginFindString(words, withOptions: [.caseInsensitive, .diacriticInsensitive]) }
  }

  func didMatchString(_ instance: PDFSelection) {
    // iOS gives the same one again and again, so each has to be copied.
    guard let one = instance.copy() as? PDFSelection else { return }
    one.color = UIColor.systemYellow.withAlphaComponent(0.5)
    found.append(one)
  }

  func documentDidEndDocumentFind(_ notification: Notification) {
    pages.highlightedSelections = found
    let here = place()?.page ?? 1
    foundAt =
      found.firstIndex { selection in
        guard let page = selection.pages.first, let document = pages.document else { return false }
        return document.index(for: page) + 1 >= here
      } ?? 0
    showFound()
  }

  func step(_ isOn: Bool) {
    guard !found.isEmpty else { return }
    foundAt = (foundAt + (isOn ? 1 : -1) + found.count) % found.count
    showFound()
  }

  /// Goes to the place that was found, and says which one of how many it is.
  private func showFound() {
    if !found.isEmpty {
      pages.setCurrentSelection(found[foundAt], animate: true)
      // With a little of the page above it, so the word isn't cut off by the edge.
      let selection = found[foundAt]
      if let page = selection.pages.first {
        let words = selection.bounds(for: page)
        pages.go(to: PDFDestination(page: page, at: CGPoint(x: words.minX, y: words.maxY + 60)))
      }
    }
    onFind(["at": found.isEmpty ? 0 : foundAt + 1, "of": found.count])
  }

  // MARK: - Touches

  /// A link in the PDF does what it says instead.
  @objc private func tapped(_ tap: UITapGestureRecognizer) {
    guard !pages.areaOfInterest(for: tap.location(in: pages)).contains(.linkArea) else { return }
    onTouch()
  }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
  ) -> Bool {
    true
  }

  /// Two quick taps make the page larger, so one tap waits until it is sure.
  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRequireFailureOf other: UIGestureRecognizer
  ) -> Bool {
    (other as? UITapGestureRecognizer)?.numberOfTapsRequired == 2
  }
}
