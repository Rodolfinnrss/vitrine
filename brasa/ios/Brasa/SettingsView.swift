import SwiftUI

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage(Pref.opacity) private var opacity = 0.7
    @AppStorage(Pref.haptics) private var haptics = true
    @AppStorage(Pref.stats) private var stats = false
    @AppStorage(Pref.smooth) private var smooth = true

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    LabeledContent("Opacidade") {
                        Slider(value: $opacity, in: 0.2...1).accessibilityLabel("Opacidade dos controles")
                    }
                    Toggle("Vibrar ao tocar", isOn: $haptics)
                } header: { Text("Controles na tela") } footer: {
                    Text("Ao usar um controle Bluetooth, os da tela somem. Toque na tela para trazê-los de volta.")
                }
                Section("Imagem") {
                    Toggle("Suavizar", isOn: $smooth)
                    Toggle("Mostrar desempenho", isOn: $stats)
                }
                Section {
                    Text("O Brasa emula o processador e parte do sistema do Xbox 360. Ainda não emula o chip gráfico 3D nem o áudio, por isso jogos comerciais não funcionam.")
                    Text("Projeto independente, sem ligação com a Microsoft.")
                } header: { Text("Sobre") }
                .font(.subheadline).foregroundStyle(.secondary)
            }
            .navigationTitle("Ajustes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fechar") { dismiss() } } }
        }
    }
}
