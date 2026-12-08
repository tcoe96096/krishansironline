import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let approved = URL(fileURLWithPath: "../branding/launcher.png")
let hasApproved = FileManager.default.fileExists(atPath: approved.path)
let source = hasApproved ? approved : URL(fileURLWithPath: "../app/src/main/res/drawable-nodpi/ksol_approved_logo.webp")
guard let imageSource = CGImageSourceCreateWithURL(source as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(imageSource, 0, nil),
      image.width > 0, image.height > 0 else { fatalError("Approved logo could not be decoded") }
let side = 1024
let canvas = CGFloat(side)
guard let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8,
    bytesPerRow: side * 4, space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { fatalError("Could not create RGB canvas") }
context.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
context.fill(CGRect(x: 0, y: 0, width: canvas, height: canvas))
context.interpolationQuality = .high
let scale = (hasApproved ? 1024.0 : 880.0) / CGFloat(max(image.width, image.height))
let w = CGFloat(image.width) * scale
let h = CGFloat(image.height) * scale
context.draw(image, in: CGRect(x: (canvas-w)/2, y: (canvas-h)/2, width: w, height: h))
guard let rendered = context.makeImage() else { fatalError("Could not render logo") }
let directory = URL(fileURLWithPath: "Assets.xcassets/AppIcon.appiconset", isDirectory: true)
try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
guard let destination = CGImageDestinationCreateWithURL(directory.appendingPathComponent("AppIcon.png") as CFURL,
    UTType.png.identifier as CFString, 1, nil) else { fatalError("Could not create PNG destination") }
CGImageDestinationAddImage(destination, rendered, nil)
guard CGImageDestinationFinalize(destination) else { fatalError("Could not save icon") }
