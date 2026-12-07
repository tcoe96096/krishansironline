import SwiftUI
import UIKit
import KSOLShared

@main
struct KSOLApp: App {
    var body: some Scene {
        WindowGroup { ComposeRoot() }
    }
}

struct ComposeRoot: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> UIViewController {
        MainViewControllerKt.MainViewController(rasterizer: IOSPdfRasterizer(), exporter: IOSPdfExporter())
    }

    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}
