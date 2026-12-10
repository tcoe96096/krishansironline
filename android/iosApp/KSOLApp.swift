import SwiftUI
import UIKit
import KSOLShared

@main
struct KSOLApp: App {
    var body: some Scene {
        WindowGroup { ClassroomRoot() }
    }
}

struct ComposeRoot: UIViewControllerRepresentable {
    let startupReady: StartupReadyListener
    func makeUIViewController(context: Context) -> UIViewController {
        MainViewControllerKt.MainViewController(rasterizer: IOSPdfRasterizer(), exporter: IOSPdfExporter(), pushStore: IOSPushPreferenceStore(), studentVault: SecureSessionVault(), startupReady: startupReady)
    }

    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}

/// Device-local switches only. No account identifiers or push tokens are stored.
final class IOSPushPreferenceStore: NSObject, PushPreferenceStore {
    private let key = "ksol.push.preferences.v1"
    func read() -> String? { UserDefaults.standard.string(forKey: key) }
    func write(value: String) -> Bool {
        UserDefaults.standard.set(value, forKey: key)
        return UserDefaults.standard.string(forKey: key) == value
    }
}
