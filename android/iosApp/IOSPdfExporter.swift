import Foundation
import UIKit
import CoreText
import KSOLShared

/// Explicit Files export, with a protected temporary file removed on completion.
final class IOSPdfExporter: NSObject, NativePdfExporter, NativeStudyExporter, NativeScorecardImageExporter, NativeReviewExporter, UIDocumentPickerDelegate {
    private var renderID: UUID?
    private var pending: NativePdfExportCompletion?
    private var directory: URL?
    private weak var picker: UIDocumentPickerViewController?

    func export(pdf: KotlinByteArray, completion: NativePdfExportCompletion) {
        exportFile(pdf, format: "pdf", name: "KSOL-Official-Scorecard.pdf", maximum: 10_485_760, completion: completion)
    }
    func exportImage(pdf: KotlinByteArray, pageIndex: Int32, format: String, completion: NativePdfExportCompletion) {
        guard Thread.isMainThread, pending == nil, pageIndex >= 0, ["png","jpg"].contains(format),
              pdf.size >= 8, pdf.size <= 10_485_760 else { completion.finished(saved: false); return }
        let id = UUID()
        renderID = id
        pending = completion
        var source = Data(count: Int(pdf.size))
        source.withUnsafeMutableBytes { buffer in
            let target = buffer.bindMemory(to: UInt8.self)
            for i in 0..<Int(pdf.size) { target[i] = UInt8(bitPattern: pdf.get(index: Int32(i))) }
        }
        let input = source
        DispatchQueue.global(qos: .userInitiated).async {
            let encoded: Data? = autoreleasepool {
                guard input.starts(with: Data("%PDF-".utf8)), let provider = CGDataProvider(data: input as CFData),
                      let doc = CGPDFDocument(provider), Int(pageIndex) < doc.numberOfPages,
                      let page = doc.page(at: Int(pageIndex) + 1) else { return nil }
                let box = page.getBoxRect(.cropBox)
                guard box.width > 0, box.height > 0, box.width.isFinite, box.height.isFinite else { return nil }
                let rotated = page.rotationAngle % 180 != 0
                let scale = 3840.0 / max(box.width, box.height)
                let size = CGSize(width: max(1, ((rotated ? box.height : box.width) * scale).rounded()),
                                  height: max(1, ((rotated ? box.width : box.height) * scale).rounded()))
                let settings = UIGraphicsImageRendererFormat()
                settings.scale = 1
                settings.opaque = true
                let image = UIGraphicsImageRenderer(size: size, format: settings).image { context in
                    let rect = CGRect(origin: .zero, size: size)
                    let cg = context.cgContext
                    cg.setFillColor(UIColor.white.cgColor)
                    cg.fill(rect)
                    cg.translateBy(x: 0, y: size.height)
                    cg.scaleBy(x: 1, y: -1)
                    cg.concatenate(page.getDrawingTransform(.cropBox, rect: rect, rotate: 0, preserveAspectRatio: true))
                    cg.drawPDFPage(page)
                }
                return format == "png" ? image.pngData() : image.jpegData(compressionQuality: 0.97)
            }
            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.renderID == id, let callback = self.pending else { return }
                self.renderID = nil
                guard let data = encoded,
                      let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }),
                      var presenter = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController else {
                    self.finish(false); return
                }
                while let next = presenter.presentedViewController { presenter = next }
                self.presentFile(data, name: "KSOL-Scorecard-" + String(Int(pageIndex)+1) + "." + format, presenter: presenter, completion: callback)
            }
        }
    }
    private static func reviewPDF(_ document: String) -> Data? {
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineSpacing = 3
        let text = NSAttributedString(string: document, attributes: [
            .font: UIFont.systemFont(ofSize: 12), .paragraphStyle: paragraph,
            .foregroundColor: UIColor(red: 0.13, green: 0.11, blue: 0.21, alpha: 1)
        ])
        let setter = CTFramesetterCreateWithAttributedString(text)
        let path = CGPath(rect: CGRect(x: 36, y: 66, width: 523, height: 716), transform: nil)
        let logo = UIImage(named: "launcher")
        let purple = UIColor(red: 0.32, green: 0.16, blue: 0.57, alpha: 1)
        var offset = 0
        var page = 0
        let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842))
        let data = renderer.pdfData { context in
            while offset < text.length && page < 500 {
                let frame = CTFramesetterCreateFrame(setter, CFRangeMake(offset, 0), path, nil)
                let count = CTFrameGetVisibleStringRange(frame).length
                guard count > 0 else { break }
                page += 1
                context.beginPage()
                logo?.draw(in: CGRect(x: 163, y: 286, width: 269, height: 269), blendMode: .normal, alpha: 0.07)
                let small: [NSAttributedString.Key: Any] = [.font: UIFont.boldSystemFont(ofSize: 10), .foregroundColor: purple]
                ("KRISHAN SIR ONLINE LEARNING" as NSString).draw(at: CGPoint(x: 36, y: 21),
                    withAttributes: [.font: UIFont.boldSystemFont(ofSize: 14), .foregroundColor: purple])
                ("TEST REVIEW  /  \(page)" as NSString).draw(at: CGPoint(x: 448, y: 25), withAttributes: small)
                ("krishansir.online   |   Free tests & study materials   |   Fatehabad, Haryana 125050" as NSString)
                    .draw(at: CGPoint(x: 36, y: 802), withAttributes: small)
                let cg = context.cgContext
                cg.setFillColor(UIColor.orange.cgColor)
                cg.fill(CGRect(x: 36, y: 46, width: 523, height: 2))
                cg.fill(CGRect(x: 36, y: 790, width: 523, height: 2))
                cg.saveGState()
                cg.textMatrix = .identity
                cg.translateBy(x: 0, y: 842)
                cg.scaleBy(x: 1, y: -1)
                CTFrameDraw(frame, cg)
                cg.restoreGState()
                offset += count
            }
        }
        return offset == text.length && data.count <= 20_971_520 ? data : nil
    }

    func exportReview(document: String, completion: NativePdfExportCompletion) {
        guard Thread.isMainThread, pending == nil, !document.isEmpty, document.utf16.count <= 1_200_000
            else { completion.finished(saved: false); return }
        let id = UUID()
        renderID = id
        pending = completion
        DispatchQueue.global(qos: .userInitiated).async {
            let file = autoreleasepool { IOSPdfExporter.reviewPDF(document) }
            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.renderID == id, let callback = self.pending else { return }
                self.renderID = nil
                guard let data = file,
                      let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }),
                      var presenter = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController else {
                    self.finish(false); return
                }
                while let next = presenter.presentedViewController { presenter = next }
                self.presentFile(data, name: "KSOL-Test-Review.pdf", presenter: presenter, completion: callback)
            }
        }
    }

    func exportStudy(bytes: KotlinByteArray, format: String, completion: NativePdfExportCompletion) {
        guard ["pdf", "pptx", "docx"].contains(format) else { completion.finished(saved: false); return }
        exportFile(bytes, format: format, name: "KSOL-Study-Material." + format, maximum: 20_971_520, completion: completion)
    }
    private func exportFile(_ pdf: KotlinByteArray, format: String, name: String, maximum: Int32, completion: NativePdfExportCompletion) {
        guard Thread.isMainThread, pending == nil, pdf.size >= 8, pdf.size <= maximum,
              let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }),
              var presenter = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController else {
            completion.finished(saved: false)
            return
        }
        while let next = presenter.presentedViewController { presenter = next }
        var bytes = Data(count: Int(pdf.size))
        bytes.withUnsafeMutableBytes { buffer in
            let target = buffer.bindMemory(to: UInt8.self)
            for i in 0..<Int(pdf.size) { target[i] = UInt8(bitPattern: pdf.get(index: Int32(i))) }
        }
        defer { bytes.resetBytes(in: 0..<bytes.count) }
        let valid = format == "pdf" ? bytes.prefix(5) == Data("%PDF-".utf8) : bytes.prefix(4) == Data([80, 75, 3, 4])
        guard valid else { completion.finished(saved: false); return }
        presentFile(bytes, name: name, presenter: presenter, completion: completion)
    }
    private func presentFile(_ bytes: Data, name: String, presenter: UIViewController, completion: NativePdfExportCompletion) {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("ksol-scorecard-" + UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
            directory = folder
            let file = folder.appendingPathComponent(name)
            try bytes.write(to: file, options: [.atomic, .completeFileProtection])
            let controller = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
            controller.delegate = self
            pending = completion
            picker = controller
            presenter.present(controller, animated: true)
        } catch {
            pending = completion
            finish(false)
        }
    }
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard picker === controller else { return }
        finish(!urls.isEmpty)
    }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        guard picker === controller else { return }
        finish(false)
    }
    func cancel() {
        picker?.dismiss(animated: false)
        finish(false)
    }
    private func finish(_ saved: Bool) {
        let completion = pending
        renderID = nil
        pending = nil
        picker = nil
        cleanup()
        completion?.finished(saved: saved)
    }
    private func cleanup() {
        if let folder = directory { try? FileManager.default.removeItem(at: folder) }
        directory = nil
    }
}
