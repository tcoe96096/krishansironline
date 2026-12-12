import Foundation
import UIKit
import KSOLShared

/// Explicit Files export, with a protected temporary file removed on completion.
final class IOSPdfExporter: NSObject, NativePdfExporter, NativeStudyExporter, UIDocumentPickerDelegate {
    private var pending: NativePdfExportCompletion?
    private var directory: URL?
    private weak var picker: UIDocumentPickerViewController?

    func export(pdf: KotlinByteArray, completion: NativePdfExportCompletion) {
        exportFile(pdf, format: "pdf", name: "KSOL-Official-Scorecard.pdf", maximum: 10_485_760, completion: completion)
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
            cleanup()
            completion.finished(saved: false)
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
