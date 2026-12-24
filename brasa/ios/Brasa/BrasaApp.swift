import SwiftUI

@main
struct BrasaApp: App {
    @State private var library = Library()

    var body: some Scene {
        WindowGroup {
            LibraryView()
                .environment(library)
                .preferredColorScheme(.dark)
                .tint(Theme.ember)
        }
    }
}

enum Theme {
    static let ember = Color(red: 1.0, green: 0.48, blue: 0.16)
    static let glow = Color(red: 1.0, green: 0.76, blue: 0.48)
    static let coal = Color(red: 0.07, green: 0.055, blue: 0.05)
    static let ash = Color(red: 0.13, green: 0.105, blue: 0.095)
}

/// Preferências guardadas no aparelho.
enum Pref {
    static let opacity = "opacidadeControles"
    static let haptics = "vibracao"
    static let stats = "mostrarDesempenho"
    static let smooth = "suavizarImagem"
}
