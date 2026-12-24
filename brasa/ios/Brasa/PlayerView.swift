import SwiftUI

/// Cria o emulador só quando a tela aparece, e outro ao reiniciar.
struct PlayerView: View {
    let program: Program
    @State private var session: EmulatorSession?

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if let session {
                Player(program: program, session: session) { self.session = EmulatorSession(program: program.url) }
                    .id(ObjectIdentifier(session))
            }
        }
        .onAppear { if session == nil { session = EmulatorSession(program: program.url) } }
    }
}

private struct Player: View {
    let program: Program
    let session: EmulatorSession
    let restart: () -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var menu = false
    @State private var showLog = false
    @AppStorage(Pref.opacity) private var opacity = 0.7
    @AppStorage(Pref.haptics) private var haptics = true
    @AppStorage(Pref.stats) private var stats = false
    @AppStorage(Pref.smooth) private var smooth = true

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width > geo.size.height
            ZStack(alignment: .top) {
                Color.clear
                if wide {
                    ScreenView(session: session, smooth: smooth).ignoresSafeArea()
                    pad.ignoresSafeArea()
                } else {
                    VStack(spacing: 0) {
                        ScreenView(session: session, smooth: smooth)
                            .frame(height: geo.size.width * 9 / 16)
                            .padding(.top, 44)
                        pad.ignoresSafeArea(edges: .bottom)
                    }
                }
                topBar
                if session.state != .running { ending } else if menu { pauseMenu }
            }
        }
        .statusBarHidden()
        .persistentSystemOverlays(.hidden)
        .defersSystemGestures(on: .all)
        .sheet(isPresented: $showLog) { LogView(text: session.log) }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .onChange(of: phase) { if phase != .active, session.state == .running { pause() } }
    }

    @ViewBuilder private var pad: some View {
        if session.usingController {
            Color.clear.contentShape(.rect).onTapGesture { session.showTouchControls() }
        } else {
            TouchPad(session: session, haptics: haptics).opacity(opacity)
        }
    }

    private var topBar: some View {
        HStack(spacing: 10) {
            Button { pause() } label: {
                Image(systemName: "pause.fill").frame(width: 44, height: 32).background(.black.opacity(0.5), in: .capsule)
            }
            .accessibilityLabel("Pausar")
            if stats {
                Text("\(session.framesPerSecond) qps  \(session.millionsPerSecond) MIPS")
                    .font(.caption.monospacedDigit()).foregroundStyle(Theme.glow)
                    .padding(.horizontal, 10).frame(height: 32).background(.black.opacity(0.5), in: .capsule)
            }
        }
        .foregroundStyle(.white)
        .padding(.top, 6)
    }

    private var pauseMenu: some View {
        panel(title: program.name) {
            Button { menu = false; session.paused = false } label: { wide("Continuar") }.buttonStyle(.borderedProminent).foregroundStyle(.black)
            Button(action: restart) { wide("Reiniciar") }
            Button { showLog = true } label: { wide("Ver registro") }
            Button { dismiss() } label: { wide("Sair") }
        }
    }

    private var ending: some View {
        panel(title: failure == nil ? "O programa terminou" : "O programa parou", message: failure) {
            Button { dismiss() } label: { wide("Voltar à biblioteca") }.buttonStyle(.borderedProminent).foregroundStyle(.black)
            Button(action: restart) { wide("Abrir de novo") }
            Button { showLog = true } label: { wide("Ver registro") }
        }
    }
    private var failure: String? { if case .failed(let why) = session.state { why } else { nil } }

    private func panel(title: String, message: String? = nil, @ViewBuilder actions: () -> some View) -> some View {
        ZStack {
            Color.black.opacity(0.6).ignoresSafeArea()
            VStack(spacing: 12) {
                Text(title).font(.title3.bold()).multilineTextAlignment(.center)
                if let message { Text(message).font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center) }
                actions()
            }
            .buttonStyle(.bordered)
            .controlSize(.large)
            .padding(24)
            .frame(maxWidth: 340)
            .background(Theme.ash, in: .rect(cornerRadius: 22))
            .padding()
        }
    }

    private func wide(_ title: String) -> some View { Text(title).frame(maxWidth: .infinity) }

    private func pause() {
        guard session.state == .running else { return }
        session.paused = true
        menu = true
    }
}

private struct LogView: View {
    let text: String
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ScrollView {
                Text(text.isEmpty ? "Nada foi registrado ainda." : text)
                    .font(.system(.caption, design: .monospaced))
                    .textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding()
            }
            .defaultScrollAnchor(.bottom)
            .navigationTitle("Registro")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { ShareLink(item: text).disabled(text.isEmpty) }
                ToolbarItem(placement: .confirmationAction) { Button("Fechar") { dismiss() } }
            }
        }
    }
}
