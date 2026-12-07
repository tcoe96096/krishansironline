import AppKit
import Foundation

let source = URL(fileURLWithPath: "../app/src/main/res/drawable-nodpi/ksol_approved_logo.webp")
guard let image = NSImage(contentsOf: source), image.size.width > 0, image.size.height > 0 else {
    fatalError("Approved KSOL logo could not be decoded")
}
let side = 1024
let canvas = CGFloat(side)
guard let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side, bitsPerSample: 8, samplesPerPixel: 3, hasAlpha: false, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0),
      let context = NSGraphicsContext(bitmapImageRep: bitmap) else { fatalError("Could not create icon context") }
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = context
NSColor.white.setFill()
NSBezierPath(rect: NSRect(x: 0, y: 0, width: canvas, height: canvas)).fill()
let scale = 880.0 / max(image.size.width, image.size.height)
let w = image.size.width * scale
let h = image.size.height * scale
image.draw(in: NSRect(x: (1024-w)/2, y: (1024-h)/2, width: w, height: h), from: .zero, operation: .sourceOver, fraction: 1)
context.flushGraphics()
NSGraphicsContext.restoreGraphicsState()
guard let png = bitmap.representation(using: NSBitmapImageRep.FileType.png, properties: [:]) else { fatalError("Could not encode PNG") }
let directory = URL(fileURLWithPath: "Assets.xcassets/AppIcon.appiconset", isDirectory: true)
try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
try png.write(to: directory.appendingPathComponent("AppIcon.png"), options: Data.WritingOptions.atomic)
