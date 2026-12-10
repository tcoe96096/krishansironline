import SwiftUI
import UIKit
import AVFoundation
import KSOLShared

final class ClassroomReady: NSObject, StartupReadyListener {
    let action: () -> Void
    init(_ action: @escaping () -> Void) { self.action = action }
    func onReady() { DispatchQueue.main.async { self.action() } }
}

struct ClassroomRoot: View {
    @State private var ready = false
    @State private var visible = true
    var body: some View {
        ZStack {
            ComposeRoot(startupReady: ClassroomReady {
                guard !ready else { return }
                withAnimation(.easeOut(duration: 0.15)) { ready = true }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                    withAnimation(.easeOut(duration: 0.22)) { visible = false }
                }
            })
            if visible {
                ClassroomSplash(ready: ready)
                    .transition(.opacity)
            }
        }
    }
}

private let classroomBG = Color(red: 23/255, green: 21/255, blue: 37/255)
private let classroomGold = Color(red: 223/255, green: 185/255, blue: 125/255)

private struct ClassroomSplash: View {
    let ready: Bool
    @State private var moving = false
    var body: some View {
        ZStack {
            classroomBG.ignoresSafeArea()
            VStack(spacing: 12) {
                ClassroomVideo().frame(maxWidth: .infinity, maxHeight: .infinity)
                Text(ready ? "Welcome to Krishan Sir Online Learning" : "Preparing your learning space")
                    .font(.system(size: 14)).foregroundColor(Color(red: 0.9, green: 0.85, blue: 0.96))
                    .multilineTextAlignment(.center)
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color(red: 0.25, green: 0.20, blue: 0.31))
                        Capsule().fill(classroomGold)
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
    func makeUIView(context: Context) -> ClassroomPlayerView { ClassroomPlayerView() }
    func updateUIView(_ uiView: ClassroomPlayerView, context: Context) {}
    static func dismantleUIView(_ uiView: ClassroomPlayerView, coordinator: ()) { uiView.stop() }
}

private final class ClassroomPlayerView: UIView {
    private let playerLayer = AVPlayerLayer()
    private let logo = UIImageView()
    private var player: AVPlayer?
    private var observer: NSKeyValueObservation?
    private var readyObserver: NSKeyValueObservation?
    init() {
        super.init(frame: .zero)
        backgroundColor = UIColor(red: 23/255, green: 21/255, blue: 37/255, alpha: 1)
        logo.contentMode = .scaleAspectFit
        if let url = Bundle.main.url(forResource: "ksol_classroom_logo", withExtension: "webp") {
            logo.image = UIImage(contentsOfFile: url.path)
        }
        addSubview(logo)
        guard let url = Bundle.main.url(forResource: "ksol_classroom_intro", withExtension: "mp4") else { return }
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
                guard let self = self, layer.isReadyForDisplay, self.player != nil else { return }
                self.playerLayer.opacity = 1
                self.logo.isHidden = true
            }
        }
        observer = p.currentItem?.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
            if item.status == .failed { DispatchQueue.main.async { self?.stop(); self?.logo.isHidden = false } }
        }
        p.play()
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }
    override func layoutSubviews() {
        super.layoutSubviews()
        let size = min(bounds.width * 0.68, bounds.height * 0.6, 260)
        logo.frame = CGRect(x: (bounds.width-size)/2, y: (bounds.height-size)/2, width: size, height: size)
        playerLayer.frame = bounds
    }
    func stop() {
        observer?.invalidate(); observer = nil
        readyObserver?.invalidate(); readyObserver = nil
        player?.pause(); player = nil
        playerLayer.player = nil; playerLayer.opacity = 0
    }
    deinit { stop() }
}
