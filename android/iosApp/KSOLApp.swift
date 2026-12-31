import SwiftUI
import UIKit
import BackgroundTasks
import UserNotifications
import KSOLShared

@main
struct KSOLApp: App {
    init() {
        IOSPushPreferenceStore.shared.registerRefresh()
        _ = IOSMemoryObserver.shared
    }
    private static func forwardAuthCallback(_ url: URL?) {
        guard let url = url,
              url.scheme == "https",
              url.host == "krishansir.online",
              url.path == "/mobile-auth/callback",
              url.fragment == nil else { return }
        StudentBrowserReturn.shared.receive(address: url.absoluteString)
    }

    var body: some Scene {
        WindowGroup {
            ClassroomRoot()
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    Self.forwardAuthCallback(activity.webpageURL)
                }
                .onOpenURL { url in
                    Self.forwardAuthCallback(url)
                }
        }
    }
}

private final class IOSMemoryObserver {
    static let shared = IOSMemoryObserver()
    private var observers: [NSObjectProtocol] = []
    private init() {
        for name in [UIApplication.didReceiveMemoryWarningNotification, UIApplication.didEnterBackgroundNotification] {
            observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in
                AppMemoryPressure.shared.trim()
            })
        }
    }
    deinit { observers.forEach { NotificationCenter.default.removeObserver($0) } }
}

final class IOSStudentBrowser: NSObject, StudentBrowserHost {
    static let shared = IOSStudentBrowser()
    func createMaterial() -> BrowserPkceMaterial? {
        guard let value = try? GooglePkceMaterial.create() else { return nil }
        return BrowserPkceMaterial(verifier: value.verifier, challenge: value.challenge, nonce: value.nonce)
    }
    func launchBrowser(address: String) -> Bool {
        guard Thread.isMainThread, let url = URL(string: address), url.scheme == "https",
              url.host?.hasSuffix(".supabase.co") == true, url.path == "/auth/v1/authorize",
              UIApplication.shared.canOpenURL(url) else { return false }
        UIApplication.shared.open(url)
        return true
    }
}

struct ComposeRoot: UIViewControllerRepresentable {
    let startupReady: StartupReadyListener
    func makeUIViewController(context: Context) -> UIViewController {
        MainViewControllerKt.MainViewController(rasterizer: IOSPdfRasterizer(), exporter: IOSPdfExporter(), pushStore: IOSPushPreferenceStore.shared, studentVault: SecureSessionVault(), startupReady: startupReady, browserHost: IOSStudentBrowser.shared, lessonStorage: IOSLessonStorage())
    }

    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}

/// Device-local switches only. No account identifiers or push tokens are stored.
final class IOSPushPreferenceStore: NSObject, PushPreferenceStore, BackgroundNoticeControl, UNUserNotificationCenterDelegate {
    static let shared = IOSPushPreferenceStore()
    private let identifier = "online.krishansir.app.publicupdates"
    private let defaults = UserDefaults.standard
    private let center = UNUserNotificationCenter.current()
    private let all: Set<String> = ["tests", "study", "notices", "current_affairs"]
    private var registered = false
    private var permitted = false
    private var pending = false
    private var generation = 0

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let request = response.notification.request
        if request.identifier == identifier && response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            let topic = request.content.userInfo["topic"] as? String ?? "updates"
            DispatchQueue.main.async { PublicUpdateFeed.shared.openTopic(topic: topic) }
        }
        completionHandler()
    }

    func registerRefresh() {
        center.delegate = self
        guard !registered else { return }
        registered = BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: .main) { task in
            self.refresh(task)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(didActivate(_:)),
            name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    @objc private func didActivate(_ notification: Notification) { reconcile() }

    private func reconcile() {
        guard optedIn() else { return }
        let revision = generation
        center.getNotificationSettings { settings in
            DispatchQueue.main.async {
                guard revision == self.generation, self.optedIn() else { return }
                self.permitted = settings.authorizationStatus == .authorized
                guard self.active() else { return }
                BGTaskScheduler.shared.getPendingTaskRequests { requests in
                    DispatchQueue.main.async {
                        guard revision == self.generation, self.active() else { return }
                        self.pending = requests.contains { $0.identifier == self.identifier } || self.submit()
                    }
                }
            }
        }
    }

    func topics() -> Set<String> {
        Set(defaults.stringArray(forKey: identifier + ".topics") ?? ["tests", "study", "notices"])
    }
    func selectTopics(next: Set<String>) -> Bool {
        guard !next.isEmpty, next.isSubset(of: all) else { return false }
        let previous = topics()
        generation += 1
        for topic in all where !next.contains(topic) || !previous.contains(topic) {
            defaults.removeObject(forKey: identifier + "." + topic)
        }
        defaults.set(Array(next), forKey: identifier + ".topics")
        clearSummary()
        reconcile()
        return true
    }
    private func clearSummary() {
        defaults.removeObject(forKey: identifier + ".last")
        center.removePendingNotificationRequests(withIdentifiers: [identifier])
        center.removeDeliveredNotifications(withIdentifiers: [identifier])
    }
    func optedIn() -> Bool { defaults.bool(forKey: identifier + ".enabled") }
    func active() -> Bool {
        optedIn() && permitted && UIApplication.shared.backgroundRefreshStatus == .available
    }
    func scheduled() -> Bool { pending }
    func lastCheck() -> String? {
        guard let date = defaults.object(forKey: identifier + ".last") as? Date else { return nil }
        return DateFormatter.localizedString(from: date, dateStyle: .short, timeStyle: .short)
    }
    func openSettings() -> Bool {
        guard let url = URL(string: UIApplication.openSettingsURLString) else { return false }
        UIApplication.shared.open(url)
        return true
    }
    private func submit() -> Bool {
        guard registered, UIApplication.shared.backgroundRefreshStatus == .available else { return false }
        let request = BGAppRefreshTaskRequest(identifier: identifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 3600)
        do { try BGTaskScheduler.shared.submit(request); return true }
        catch { return false }
    }
    func enable(value: Bool, done: @escaping (KotlinBoolean) -> Void) {
        generation += 1
        let revision = generation
        if !value {
            defaults.set(false, forKey: identifier + ".enabled")
            BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: identifier)
            pending = false
            for topic in all { defaults.removeObject(forKey: identifier + "." + topic) }
            clearSummary()
            done(KotlinBoolean(bool: true))
            return
        }
        center.requestAuthorization(options: [.alert, .sound]) { granted, error in
            DispatchQueue.main.async {
                guard revision == self.generation else { done(KotlinBoolean(bool: false)); return }
                self.permitted = granted && error == nil
                self.pending = self.permitted && self.submit()
                if self.pending { self.defaults.set(true, forKey: self.identifier + ".enabled") }
                done(KotlinBoolean(bool: self.pending))
            }
        }
    }

    private func refresh(_ task: BGTask) {
        pending = false
        guard optedIn() else { task.setTaskCompleted(success: true); return }
        pending = submit()
        let revision = generation
        let selected = topics()
        var finished = false
        func finish(_ success: Bool) {
            guard !finished else { return }
            finished = true
            task.expirationHandler = nil
            task.setTaskCompleted(success: success)
        }
        task.expirationHandler = { DispatchQueue.main.async { finish(false) } }
        center.getNotificationSettings { settings in
            DispatchQueue.main.async {
                guard !finished, revision == self.generation, self.optedIn(),
                      settings.authorizationStatus == .authorized else { finish(false); return }
                self.permitted = true
                PublicUpdateFeed.shared.refreshPublic(selection: selected) { response, error in
                    DispatchQueue.main.async {
                        guard !finished, revision == self.generation, self.active(), error == nil,
                              let feed = response, !feed.isEmpty,
                              Set(feed.keys).isSubset(of: selected) else { finish(false); return }
                        var history = [String: [String]]()
                        var changed = Set<String>()
                        var count = 0
                        var newsChanged = false
                        for (topic, ids) in feed {
                            let key = self.identifier + "." + topic
                            let old = self.defaults.stringArray(forKey: key)
                            if topic == "current_affairs", let marker = ids.first {
                                let last = old?.first ?? ""
                                newsChanged = PublicUpdateFeed.shared.newsAdvanced(marker: marker, previous: last)
                                if marker > last { history[key] = [marker] }
                                continue
                            }
                            if let old = old {
                                let delta = Set(ids).subtracting(old).count
                                if delta > 0 { changed.insert(topic) }
                                count += delta
                            }
                            var seen = Set<String>()
                            history[key] = Array((ids + (old ?? [])).filter { seen.insert($0).inserted }.prefix(200))
                        }
                        func save() {
                            guard !finished, revision == self.generation, self.optedIn() else { finish(false); return }
                            for (key, ids) in history { self.defaults.set(ids, forKey: key) }
                            // Missing topics keep their previous history for the next scheduled check.
                            if Set(feed.keys) == selected {
                                self.defaults.set(Date(), forKey: self.identifier + ".last")
                            }
                            finish(true)
                        }
                        guard count > 0 || newsChanged else { save(); return }
                        let message = UNMutableNotificationContent()
                        if newsChanged { changed.insert("current_affairs") }
                        message.userInfo = ["topic": changed.count == 1 ? (changed.first ?? "updates") : "updates"]
                        message.title = "KSOL"
                        let hindi = Locale.preferredLanguages.first?.hasPrefix("hi") == true
                        var parts = [String]()
                        if count > 0 { parts.append(hindi ? "नए सार्वजनिक अपडेट: \(count)" : "New public updates: \(count)") }
                        if newsChanged { parts.append(hindi ? "नए करेंट अफेयर्स" : "New current affairs") }
                        message.body = parts.joined(separator: " · ")
                        message.sound = .default
                        self.center.add(UNNotificationRequest(identifier: self.identifier, content: message, trigger: nil)) { issue in
                            DispatchQueue.main.async {
                                if issue == nil { save() } else { finish(false) }
                            }
                        }
                    }
                }
            }
        }
    }

    private let key = "ksol.push.preferences.v1"
    func read() -> String? { UserDefaults.standard.string(forKey: key) }
    func write(value: String) -> Bool {
        UserDefaults.standard.set(value, forKey: key)
        return UserDefaults.standard.string(forKey: key) == value
    }
}
