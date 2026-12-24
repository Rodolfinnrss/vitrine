import SwiftUI
import UniformTypeIdentifiers

struct LibraryView: View {
    @Environment(Library.self) private var library
    @Environment(\.scenePhase) private var phase
    @State private var playing: Program?
    @State private var importing = false
    @State private var showSettings = false
    @State private var removing: Program?
    @State private var problem: String?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(library.programs) { program in
                        row(program)
                            .swipeActions {
                                Button("Apagar", role: .destructive) { removing = program }
                            }
                    }
                    if library.programs.isEmpty { emptyState }
                } header: { Text("Seus programas") }

                Section {
                    ForEach(Library.bundled) { row($0) }
                } header: { Text("Já vem com o Brasa") }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.coal)
            .navigationTitle("Brasa")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Ajustes", systemImage: "gearshape") { showSettings = true }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Importar", systemImage: "plus") { importing = true }
                }
            }
            .refreshable { library.refresh() }
        }
        .fullScreenCover(item: $playing) { PlayerView(program: $0) }
        .sheet(isPresented: $showSettings) { SettingsView() }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.xex, .folder]) { result in
            attempt { try library.add(result.get()) }
        }
        .onOpenURL { url in attempt { try library.add(url) } }
        .confirmationDialog("Apagar \(removing?.name ?? "")?", isPresented: present($removing), titleVisibility: .visible, presenting: removing) { program in
            Button("Apagar", role: .destructive) { attempt { try library.delete(program) } }
            Button("Cancelar", role: .cancel) {}
        } message: { _ in Text("O arquivo .xex será removido deste aparelho.") }
        .alert("Algo deu errado", isPresented: present($problem), presenting: problem) { _ in
            Button("OK") {}
        } message: { Text($0) }
        .onChange(of: phase) { if phase == .active { library.refresh() } }
        .onAppear {
            // "-abrir faisca" na linha de comando abre direto; usado nos testes automáticos.
            if let file = UserDefaults.standard.string(forKey: "abrir") {
                playing = Library.bundled.first { $0.url.deletingPathExtension().lastPathComponent == file }
            }
        }
    }

    private func row(_ program: Program) -> some View {
        Button { playing = program } label: {
            HStack(spacing: 14) {
                Cover(name: program.name)
                VStack(alignment: .leading, spacing: 2) {
                    Text(program.name).font(.headline).foregroundStyle(.white)
                    Text(program.detail).font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: "play.fill").foregroundStyle(Theme.ember).accessibilityHidden(true)
            }
            .padding(.vertical, 4)
        }
        .listRowBackground(Theme.ash)
    }

    private var emptyState: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Nenhum programa importado").font(.headline)
            Text("O Brasa abre arquivos .xex sem criptografia, como os feitos por fãs. Jogos comerciais ainda não funcionam.")
                .font(.subheadline).foregroundStyle(.secondary)
            Button("Importar arquivo") { importing = true }
                .buttonStyle(.borderedProminent).foregroundStyle(.black)
        }
        .padding(.vertical, 8)
        .listRowBackground(Theme.ash)
    }

    private func present<T>(_ item: Binding<T?>) -> Binding<Bool> {
        Binding(get: { item.wrappedValue != nil }, set: { if !$0 { item.wrappedValue = nil } })
    }

    private func attempt(_ work: () throws -> Void) {
        do { try work() } catch { problem = error.localizedDescription }
    }
}

/// Capa gerada a partir do nome: a posição e o tom do brilho mudam de um para outro.
private struct Cover: View {
    let name: String
    var body: some View {
        let seed = name.unicodeScalars.reduce(7) { ($0 &* 31 &+ Int($1.value)) & 0xFFFF }
        let tone = Color(hue: 0.01 + Double(seed % 11) * 0.01, saturation: 0.85, brightness: 0.95)
        RoundedRectangle(cornerRadius: 10)
            .fill(RadialGradient(colors: [tone, tone.opacity(0.25), .black],
                                 center: UnitPoint(x: 0.25 + Double(seed % 5) * 0.12, y: 0.7), startRadius: 2, endRadius: 46))
            .overlay(Text(name.prefix(1).uppercased()).font(.system(size: 24, weight: .heavy, design: .rounded)).foregroundStyle(.white))
            .frame(width: 52, height: 52)
            .accessibilityHidden(true)
    }
}

extension UTType {
    static let xex = UTType(importedAs: "app.brasa.xex")
}
