import ExpoModulesCore
import PDFKit
import UIKit
import WebKit

/// Shows the PDFs of manuals and guides with iOS's own PDFKit.
public final class PdfPagesModule: Module {
  private let reading = DispatchQueue(label: "presspause.pdf.words", qos: .userInitiated)
  private let reader = PageReader()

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

    /// Every word of a page with its place, row by row. The first page is 1. It has a queue of its own, because
    /// a scan is read off its picture, and that takes a second or two.
    AsyncFunction("words") { (file: URL, number: Int) throws -> [String: Any] in
      try self.reader.words(file, number)
    }.runOnQueue(reading)

    /// Draws one part of a page as a picture. The box is given as shares of the page.
    AsyncFunction("piece") { (file: URL, number: Int, box: PageBox, to: URL) throws in
      try self.reader.piece(file, number, box.rect, to)
    }.runOnQueue(reading)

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
      Events("onPlace", "onFail", "onFind", "onTouch", "onDrag")

      Prop("file") { (view: PdfPagesView, file: URL) in
        view.file = file
      }
      Prop("startPage") { (view: PdfPagesView, page: Int) in
        view.startPage = page
      }
      Prop("startWithin") { (view: PdfPagesView, within: Double) in
        view.startWithin = within
      }
      /// Two pages beside each other, with the cover by itself like in a book.
      Prop("isSpread") { (view: PdfPagesView, isSpread: Bool) in
        view.isSpread = isSpread
      }
      Prop("lights") { (view: PdfPagesView, lights: [PageLight]) in
        view.lights = lights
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
      /// Brings a part of a page into the view, when it isn't there already.
      AsyncFunction("show") { (view: PdfPagesView, page: Int, box: PageBox) in
        view.show(page, box.rect)
      }
      /// Which part of which page lies under a part of the view.
      AsyncFunction("under") { (view: PdfPagesView, box: PageBox) -> [String: Any]? in
        view.under(box.rect)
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

/// A part of a page or of the view, as shares of its size, from the top left.
struct PageBox: Record {
  @Field var x = 0.0
  @Field var y = 0.0
  @Field var w = 0.0
  @Field var h = 0.0
  var rect: CGRect { CGRect(x: x, y: y, width: w, height: h) }
}

/// Something that is lit on a page: a line that is being read, the word in it, or what the player picked.
struct PageLight: Record {
  @Field var page = 0
  @Field var x = 0.0
  @Field var y = 0.0
  @Field var w = 0.0
  @Field var h = 0.0
  @Field var color: UIColor?
  @Field var edge: UIColor?
  /// A number in the corner, for the order of the columns.
  @Field var mark = ""
}

/// Lies over one page and moves and grows with it. PDFKit puts it there.
private final class LightSheet: UIView {
  var lights: [PageLight] = [] {
    didSet { setNeedsDisplay() }
  }

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    isOpaque = false
    backgroundColor = .clear
    contentMode = .redraw
  }

  required init?(coder: NSCoder) { nil }

  override func draw(_ rect: CGRect) {
    for light in lights {
      let box = CGRect(
        x: light.x * bounds.width, y: light.y * bounds.height,
        width: light.w * bounds.width, height: light.h * bounds.height)
      if let color = light.color {
        color.setFill()
        UIRectFillUsingBlendMode(box, .normal)
      }
      if let edge = light.edge {
        edge.setStroke()
        let line = UIBezierPath(rect: box.insetBy(dx: 1, dy: 1))
        line.lineWidth = 2
        // What isn't picked yet has a broken line around it.
        if light.color == nil { line.setLineDash([7, 5], count: 2, phase: 0) }
        line.stroke()
        if !light.mark.isEmpty {
          let size = max(18, bounds.width * 0.05)
          let corner = CGRect(x: box.minX, y: box.minY, width: size * 1.4, height: size * 1.4)
          edge.setFill()
          UIRectFill(corner)
          let words = NSAttributedString(
            string: light.mark,
            attributes: [.font: UIFont.boldSystemFont(ofSize: size), .foregroundColor: UIColor.white])
          let wide = words.size()
          words.draw(at: CGPoint(x: corner.midX - wide.width / 2, y: corner.midY - wide.height / 2))
        }
      }
    }
  }
}

/// Paper of about the width of a phone, so the words are large enough to read on one.
private final class GuidePaper: UIPrintPageRenderer {
  override var paperRect: CGRect { CGRect(x: 0, y: 0, width: 420, height: 595) }
  override var printableRect: CGRect { paperRect.insetBy(dx: 22, dy: 28) }
}

/// All pages under each other. iOS does the scrolling, pinching and double taps itself.
final class PdfPagesView: ExpoView, UIGestureRecognizerDelegate, PDFDocumentDelegate,
  PDFPageOverlayViewProvider
{
  var file: URL?
  var startPage = 1
  /// How far into that page the top of the screen was, as a part of its height. Less than 0 is above it.
  var startWithin = 0.0

  var isSpread = false {
    didSet { if isSpread != oldValue { spread() } }
  }
  var lights: [PageLight] = [] {
    didSet { light() }
  }

  private let onPlace = EventDispatcher()
  private let onFail = EventDispatcher()
  private let onFind = EventDispatcher()
  private let onTouch = EventDispatcher()
  private let onDrag = EventDispatcher()
  private let pages = PDFView()
  /// The sheets PDFKit has over its pages now, by the number of the page.
  private var sheets: [Int: LightSheet] = [:]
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
    // PDFKit only asks for these when it knows of them before it gets the PDF.
    pages.pageOverlayViewProvider = self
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
        self.sheets = [:]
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
    fit()
    go(to: place?.page ?? startPage, within: place?.within ?? startWithin)
    if isFirst { listen() }
  }

  /// Lays the pages out again, one or two beside each other, and stays on the same one.
  private func spread() {
    let before = place()
    pages.displaysAsBook = isSpread
    pages.displayMode = isSpread ? .twoUpContinuous : .singlePageContinuous
    guard pages.document != nil, laidOut != .zero, let before else { return }
    startPage = before.page
    startWithin = before.within
    fit()
    go(to: before.page, within: before.within)
  }

  /// As wide as the room, and that is also as small as it gets.
  private func fit() {
    pages.autoScales = true
    pages.layoutDocumentView()
    let fits = pages.scaleFactorForSizeToFit
    pages.minScaleFactor = fits
    pages.maxScaleFactor = max(4, fits * 6)
    pages.scaleFactor = fits
  }

  /// The scroll view is inside of PDFKit's own, so it is looked for once the pages are there.
  private func listen() {
    var views: [UIView] = pages.subviews
    while let view = views.popLast() {
      if let scroll = view as? UIScrollView {
        scroll.scrollsToTop = false
        scroll.panGestureRecognizer.addTarget(self, action: #selector(dragged))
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

  // MARK: - Light

  func pdfView(_ view: PDFView, overlayViewFor page: PDFPage) -> UIView? {
    guard let document = view.document else { return nil }
    let number = document.index(for: page) + 1
    let sheet = sheets[number] ?? LightSheet()
    sheets[number] = sheet
    sheet.lights = lights.filter { $0.page == number }
    return sheet
  }

  func pdfView(_ pdfView: PDFView, willEndDisplayingOverlayView overlayView: UIView, for page: PDFPage) {
    sheets = sheets.filter { $0.value !== overlayView }
  }

  private func light() {
    let byPage = Dictionary(grouping: lights, by: \.page)
    for (number, sheet) in sheets {
      let now = byPage[number] ?? []
      if !now.isEmpty || !sheet.lights.isEmpty { sheet.lights = now }
    }
  }

  // MARK: - Places on a page

  /// Scrolls until this part of a page is in the upper half. It stays put while it is well in view.
  func show(_ number: Int, _ box: CGRect) {
    guard let document = pages.document, let page = document.page(at: number - 1), let scroller else { return }
    let place = pages.convert(PageSpace(page).toPage(box), from: page)
    let room = pages.bounds
    var by = CGPoint.zero
    if place.minY < room.height * 0.12 || place.maxY > room.height * 0.7 { by.y = place.minY - room.height * 0.3 }
    // Sideways only when the page is larger than the view.
    if place.minX < 0 || place.maxX > room.width {
      by.x = place.width > room.width ? place.minX - 12 : place.midX - room.width / 2
    }
    guard by != .zero else { return }
    let inset = scroller.adjustedContentInset
    let most = CGPoint(
      x: max(-inset.left, scroller.contentSize.width + inset.right - scroller.bounds.width),
      y: max(-inset.top, scroller.contentSize.height + inset.bottom - scroller.bounds.height))
    let to = CGPoint(
      x: min(max(scroller.contentOffset.x + by.x, -inset.left), most.x),
      y: min(max(scroller.contentOffset.y + by.y, -inset.top), most.y))
    let isNear = abs(by.y) < room.height * 2 && !UIAccessibility.isReduceMotionEnabled
    scroller.setContentOffset(to, animated: isNear)
  }

  /// The page under the middle of a part of the view, and which part of that page it is.
  func under(_ part: CGRect) -> [String: Any]? {
    let box = CGRect(
      x: part.minX * pages.bounds.width, y: part.minY * pages.bounds.height,
      width: part.width * pages.bounds.width, height: part.height * pages.bounds.height)
    guard let document = pages.document,
      let page = pages.page(for: CGPoint(x: box.midX, y: box.midY), nearest: true)
    else { return nil }
    let found = PageSpace(page).fromPage(pages.convert(box, to: page))
      .intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
    guard !found.isNull, !found.isEmpty else { return nil }
    return [
      "page": document.index(for: page) + 1,
      "x": found.minX, "y": found.minY, "w": found.width, "h": found.height,
    ]
  }

  // MARK: - Touches

  @objc private func dragged(_ pan: UIPanGestureRecognizer) {
    if pan.state == .began { onDrag() }
  }

  /// A link in the PDF does what it says instead.
  @objc private func tapped(_ tap: UITapGestureRecognizer) {
    let spot = tap.location(in: pages)
    guard !pages.areaOfInterest(for: spot).contains(.linkArea) else { return }
    // Beside the pages there is no place to tell.
    guard let document = pages.document, let page = pages.page(for: spot, nearest: false) else {
      onTouch(["page": 0, "x": 0, "y": 0])
      return
    }
    let place = PageSpace(page).fromPage(CGRect(origin: pages.convert(spot, to: page), size: .zero))
    onTouch(["page": document.index(for: page) + 1, "x": place.minX, "y": place.minY])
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
