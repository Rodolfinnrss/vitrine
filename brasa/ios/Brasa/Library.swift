import Foundation
import Observation

struct Program: Identifiable, Hashable {
    let url: URL
    let name: String
    let detail: String
    let bundled: Bool
    var id: URL { url }
}

/// Os programas que vêm com o app e os que a pessoa importou para Documentos.
@Observable
final class Library {
    private(set) var programs: [Program] = []
    private let fm = FileManager.default
    private var documents: URL { fm.urls(for: .documentDirectory, in: .userDomainMask)[0] }

    static let bundled: [Program] = [
        ("faisca", "Faísca", "Jogo de demonstração"),
        ("autoteste", "Autoteste", "Confere se o núcleo funciona neste aparelho"),
    ].compactMap { file, name, detail in
        Bundle.main.url(forResource: file, withExtension: "xex").map { Program(url: $0, name: name, detail: detail, bundled: true) }
    }

    init() { refresh() }

    func refresh() {
        var found: [Program] = []
        let keys: [URLResourceKey] = [.isRegularFileKey, .fileSizeKey]
        if let walker = fm.enumerator(at: documents, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles]) {
            for case let url as URL in walker where url.pathExtension.lowercased() == "xex" {
                guard let info = try? url.resourceValues(forKeys: Set(keys)), info.isRegularFile == true else { continue }
                let folder = url.deletingLastPathComponent()
                let stem = url.deletingPathExtension().lastPathComponent
                // Jogos em pasta costumam se chamar "default.xex": o nome útil é o da pasta.
                let inRoot = folder.standardizedFileURL == documents.standardizedFileURL
                let name = stem.lowercased() == "default" && !inRoot ? folder.lastPathComponent : stem
                let size = ByteCountFormatter.string(fromByteCount: Int64(info.fileSize ?? 0), countStyle: .file)
                found.append(Program(url: url, name: name, detail: size, bundled: false))
            }
        }
        programs = found.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    /// Copia um .xex, ou uma pasta de jogo inteira, para Documentos.
    func add(_ source: URL) throws {
        let scoped = source.startAccessingSecurityScopedResource()
        defer { if scoped { source.stopAccessingSecurityScopedResource() } }

        var isFolder: ObjCBool = false
        guard fm.fileExists(atPath: source.path, isDirectory: &isFolder) else { throw ImportError.unreadable }
        if isFolder.boolValue {
            let hasProgram = fm.enumerator(at: source, includingPropertiesForKeys: nil)?.contains { ($0 as? URL)?.pathExtension.lowercased() == "xex" } ?? false
            guard hasProgram else { throw ImportError.noProgram }
        } else {
            guard source.pathExtension.lowercased() == "xex" else { throw ImportError.wrongType }
        }

        var target = documents.appendingPathComponent(source.lastPathComponent)
        let stem = source.deletingPathExtension().lastPathComponent, ext = source.pathExtension
        var copy = 2
        while fm.fileExists(atPath: target.path) {
            target = documents.appendingPathComponent(ext.isEmpty ? "\(stem) \(copy)" : "\(stem) \(copy).\(ext)")
            copy += 1
        }
        try fm.copyItem(at: source, to: target)
        refresh()
    }

    /// Apaga só o executável. Os outros arquivos da pasta ficam, porque podem ser de outro programa.
    func delete(_ program: Program) throws {
        guard !program.bundled else { return }
        try fm.removeItem(at: program.url)
        refresh()
    }

    enum ImportError: LocalizedError {
        case unreadable, wrongType, noProgram
        var errorDescription: String? {
            switch self {
            case .unreadable: "Não foi possível ler o arquivo escolhido."
            case .wrongType: "Escolha um arquivo .xex ou uma pasta que tenha um."
            case .noProgram: "Não há nenhum arquivo .xex nessa pasta."
            }
        }
    }
}
