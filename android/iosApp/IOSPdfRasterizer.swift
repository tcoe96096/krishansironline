import Foundation
import PDFKit
import UIKit
import KSOLShared

/// Native PDFKit renderer, no on-disk document or share action.
final class IOSPdfRasterizer: NSObject, NativePdfRasterizer {
    func rasterize(pdf: KotlinByteArray, index: Int32) -> NativePdfRaster? {
        guard pdf.size >= 8, pdf.size <= 10_485_760, index >= 0 else { return nil }
        return autoreleasepool {
            var data = Data(count: Int(pdf.size))
            data.withUnsafeMutableBytes { buffer in
                let target = buffer.bindMemory(to: UInt8.self)
                for i in 0..<Int(pdf.size) {
                    target[i] = UInt8(bitPattern: pdf.get(index: Int32(i)))
                }
            }
            defer { data.resetBytes(in: 0..<data.count) }
            guard let document = PDFDocument(data: data),
                  !document.isLocked,
                  document.pageCount > 0, document.pageCount <= 1000,
                  Int(index) < document.pageCount,
                  let page = document.page(at: Int(index)) else { return nil }
            let bounds = page.bounds(for: .mediaBox)
            guard bounds.width.isFinite, bounds.height.isFinite,
                  bounds.width > 0, bounds.height > 0 else { return nil }
            let factor = min(2.0, 1000.0 / max(bounds.width, bounds.height))
            let size = CGSize(width: max(1, bounds.width * factor), height: max(1, bounds.height * factor))
            let image = page.thumbnail(of: size, for: .mediaBox)
            guard let cg = image.cgImage, cg.width <= 4096, cg.height <= 4096,
                  cg.width * cg.height <= 12_000_000,
                  let png = image.pngData(), !png.isEmpty, png.count <= 8_000_000 else { return nil }
            let bytes = KotlinByteArray(size: Int32(png.count))
            for (offset, byte) in png.enumerated() {
                bytes.set(index: Int32(offset), value: Int8(bitPattern: byte))
            }
            return NativePdfRaster(png: bytes, pageCount: Int32(document.pageCount))
        }
    }
}
