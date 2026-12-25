import SwiftUI
import UIKit
import WebKit

@main
struct HordaApp: App {
    var body: some Scene {
        WindowGroup {
            Tela()
                .ignoresSafeArea()
                .background(Color.black)
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
                .defersSystemGestures(on: .all) // arrastar perto da borda não sai do jogo
        }
    }
}

private struct Tela: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> JogoViewController { JogoViewController() }
    func updateUIViewController(_ controller: JogoViewController, context: Context) {}
}

/// Mostra o jogo (Web/index.html, tudo em um arquivo só) e cuida do que a página não alcança:
/// progresso no UserDefaults e vibração.
final class JogoViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private static let chave = "progresso"
    private var web: WKWebView!
    private let media = UIImpactFeedbackGenerator(style: .medium)
    private let forte = UIImpactFeedbackGenerator(style: .heavy)
    private let aviso = UINotificationFeedbackGenerator()

    override func loadView() {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(Repassa(self), name: "jogo")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.backgroundColor = .black
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        UIApplication.shared.isIdleTimerDisabled = true
        carrega()
    }

    private func carrega() {
        // Entrega o progresso salvo antes de o jogo começar.
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        if let salvo = UserDefaults.standard.string(forKey: Self.chave),
           let dados = try? JSONEncoder().encode(salvo), let texto = String(data: dados, encoding: .utf8) {
            scripts.addUserScript(WKUserScript(source: "window.__salvo = \(texto);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        guard let pagina = Bundle.main.url(forResource: "index", withExtension: "html") else {
            fatalError("index.html não está no app: rode `npm run build` em horda/jogo antes de compilar")
        }
        web.loadFileURL(pagina, allowingReadAccessTo: pagina.deletingLastPathComponent())
    }

    // O iOS pode encerrar a página por falta de memória; recomeça do menu, com o progresso salvo.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { carrega() }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let corpo = message.body as? [String: Any] else { return }
        if let progresso = corpo["salva"] as? String { UserDefaults.standard.set(progresso, forKey: Self.chave) }
        switch corpo["vibra"] as? String {
        case "media": media.impactOccurred()
        case "forte": forte.impactOccurred()
        case "sucesso": aviso.notificationOccurred(.success)
        case "erro": aviso.notificationOccurred(.error)
        default: break
        }
    }
}

/// O WKUserContentController segura quem recebe as mensagens; este intermediário evita o ciclo.
private final class Repassa: NSObject, WKScriptMessageHandler {
    weak var destino: WKScriptMessageHandler?
    init(_ destino: WKScriptMessageHandler) { self.destino = destino }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        destino?.userContentController(controller, didReceive: message)
    }
}
