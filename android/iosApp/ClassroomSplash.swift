import SwiftUI
import UIKit
import AVFoundation
import OSLog

private let startupLog = Logger(subsystem: "online.krishansir.app", category: "KSOLStartup")
import KSOLShared

final class ClassroomReady: NSObject, StartupReadyListener {
    let action: () -> Void
    init(_ action: @escaping () -> Void) { self.action = action }
    func onReady() { DispatchQueue.main.async { self.action() } }
}

struct ClassroomRoot: View {
    @State private var ready = false
    @State private var visible = true
    @State private var videoDone = false

    private func dismissIfReady() {
        guard ready && videoDone && visible else { return }
        withAnimation(.easeOut(duration: 0.22)) { visible = false }
    }

    var body: some View {
        ZStack {
            ComposeRoot(startupReady: ClassroomReady {
                guard !ready else { return }
                withAnimation(.easeOut(duration: 0.15)) { ready = true }
                dismissIfReady()
            })
            if visible {
                ClassroomSplash(ready: ready, onFinished: {
                    videoDone = true
                    dismissIfReady()
                })
                    .transition(.opacity)
            }
        }
        .onAppear {
            // Safety ceiling for a stalled decoder, not a fixed loading delay.
            DispatchQueue.main.asyncAfter(deadline: .now() + 26) {
                if visible && !videoDone {
                    startupLog.warning("Startup video exceeded safety ceiling; continuing with app")
                    videoDone = true; dismissIfReady()
                }
            }
        }
    }
}

private let classroomBG = Color(red: 215/255, green: 201/255, blue: 220/255)
private let classroomPurple = Color(red: 76/255, green: 17/255, blue: 126/255)
private let classroomOrange = Color(red: 196/255, green: 71/255, blue: 8/255)

private struct ClassroomSplash: View {
    let ready: Bool
    let onFinished: () -> Void
    @State private var moving = false
    var body: some View {
        ZStack {
            classroomBG.ignoresSafeArea()
            VStack(spacing: 12) {
                ClassroomVideo(onFinished: onFinished).frame(maxWidth: .infinity, maxHeight: .infinity)
                Text(ready ? "Welcome to Krishan Sir Online Learning" : "Preparing your learning space")
                    .font(.system(size: 14)).foregroundColor(classroomPurple)
                    .multilineTextAlignment(.center)
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color(red: 223/255, green: 210/255, blue: 239/255))
                        Capsule().fill(LinearGradient(colors: [classroomPurple, classroomOrange], startPoint: .leading, endPoint: .trailing))
                            .frame(width: ready ? geo.size.width : geo.size.width * 0.28)
                            .offset(x: ready ? 0 : (moving ? geo.size.width * 0.72 : 0))
                    }.clipped()
                }.frame(height: 5).padding(.horizontal, 46).padding(.bottom, 26)
            }.padding(.top, 4)
        }
        .onAppear {
            withAnimation(.easeInOut(duration: 0.85).repeatForever(autoreverses: true)) { moving = true }
        }
        .accessibilityLabel(ready ? "App ready" : "Preparing your learning space")
    }
}

private struct ClassroomVideo: UIViewRepresentable {
    let onFinished: () -> Void
    func makeUIView(context: Context) -> ClassroomPlayerView { ClassroomPlayerView(onFinished: onFinished) }
    func updateUIView(_ uiView: ClassroomPlayerView, context: Context) {}
    static func dismantleUIView(_ uiView: ClassroomPlayerView, coordinator: ()) { uiView.stop() }
}

private final class ClassroomPlayerView: UIView {
    private let playerLayer = AVPlayerLayer()
    private let logo = UIImageView()
    private var player: AVPlayer?
    private var observer: NSKeyValueObservation?
    private var readyObserver: NSKeyValueObservation?
    private var completionObserver: NSObjectProtocol?
    private var ended = false
    private var renderedFrame = false
    private let onFinished: () -> Void
    init(onFinished: @escaping () -> Void) {
        self.onFinished = onFinished
        super.init(frame: .zero)
        backgroundColor = UIColor(red: 215/255, green: 201/255, blue: 220/255, alpha: 1)
        logo.contentMode = .scaleAspectFit
        if let url = Bundle.main.url(forResource: "ksol_classroom_logo", withExtension: "png") {
            logo.image = UIImage(contentsOfFile: url.path)
        }
        addSubview(logo)
        guard let url = Bundle.main.url(forResource: "ksol_classroom_intro", withExtension: "mp4") else {
            DispatchQueue.main.async { [weak self] in self?.endPlayback(failed: true) }
            return
        }
        let p = AVPlayer(url: url)
        player = p
        p.isMuted = true
        p.actionAtItemEnd = .pause
        playerLayer.player = p
        playerLayer.videoGravity = .resizeAspect
        playerLayer.opacity = 0
        layer.addSublayer(playerLayer)
        readyObserver = playerLayer.observe(\.isReadyForDisplay, options: [.initial, .new]) { [weak self] layer, _ in
            DispatchQueue.main.async {
                guard let self = self, layer.isReadyForDisplay, self.player != nil, !self.ended, !self.renderedFrame else { return }
                self.renderedFrame = true
                startupLog.notice("Startup video first frame ready")
                self.playerLayer.opacity = 1
                self.logo.isHidden = true
            }
        }
        observer = p.currentItem?.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
            if item.status == .failed { DispatchQueue.main.async { self?.endPlayback(failed: true) } }
        }
        completionObserver = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: p.currentItem, queue: .main) { [weak self] _ in
            guard let self = self else { return }
            self.endPlayback(failed: !self.renderedFrame)
        }
        // Cold simulator decoder initialization can exceed four seconds.
        // Keep the original logo visible until the first actual video frame.
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
            guard let self = self, !self.renderedFrame, !self.ended else { return }
            self.endPlayback(failed: true)
        }
        startupLog.notice("Startup video playback requested")
        p.play()
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }
    override func layoutSubviews() {
        super.layoutSubviews()
        let size = min(bounds.width * 0.68, bounds.height * 0.6, 260)
        logo.frame = CGRect(x: (bounds.width-size)/2, y: (bounds.height-size)/2, width: size, height: size)
        playerLayer.frame = bounds
    }
    private func endPlayback(failed: Bool) {
        guard !ended else { return }
        ended = true
        if failed {
            startupLog.warning("Startup video fallback activated")
            stop(); logo.isHidden = false
        } else {
            startupLog.notice("Startup video played to end")
        }
        onFinished()
    }
    func stop() {
        if let token = completionObserver { NotificationCenter.default.removeObserver(token); completionObserver = nil }
        observer?.invalidate(); observer = nil
        readyObserver?.invalidate(); readyObserver = nil
        player?.pause(); player = nil
        playerLayer.player = nil; playerLayer.opacity = 0
    }
    deinit { stop() }
}
