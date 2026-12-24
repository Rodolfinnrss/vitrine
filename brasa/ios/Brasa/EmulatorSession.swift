import Foundation
import GameController
import Observation

/// Uma execução do núcleo. Criada ao abrir um programa e destruída ao sair.
@Observable
final class EmulatorSession {
    enum State: Equatable { case running, exited, failed(String) }

    private(set) var state: State = .running
    private(set) var log = ""
    private(set) var framesPerSecond = 0
    private(set) var millionsPerSecond = 0
    /// Verdadeiro depois que um controle físico é usado; tocar na tela desfaz.
    private(set) var usingController = false
    var paused = false { didSet { brasa_set_paused(emu, paused) } }

    @ObservationIgnored private let emu: OpaquePointer
    @ObservationIgnored private var touchPad = brasa_pad()
    @ObservationIgnored private var timer: Timer?
    @ObservationIgnored private var last = (time: Date(), stats: brasa_stats())

    init(program: URL) {
        emu = brasa_create()
        if brasa_load(emu, program.path), brasa_start(emu) {
            timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.refresh() }
        } else {
            state = .failed(String(cString: brasa_get_error(emu)))
        }
        refresh()
    }

    deinit {
        timer?.invalidate()
        brasa_destroy(emu)
    }

    func setTouch(_ pad: brasa_pad) { touchPad = pad }
    func showTouchControls() { usingController = false }

    /// Chamado a cada atualização da tela: junta o toque com o controle físico.
    func sendInput() {
        var pad = touchPad
        // Só estar na lista não basta: o iOS às vezes informa controles que ninguém está usando.
        if let g = GCController.current?.extendedGamepad ?? GCController.controllers().first(where: { $0.extendedGamepad != nil })?.extendedGamepad {
            let sticks = [g.leftThumbstick, g.rightThumbstick].contains { max(abs($0.xAxis.value), abs($0.yAxis.value)) > 0.3 }
            if !usingController, sticks || g.allButtons.contains(where: \.isPressed) { usingController = true }
            func add(_ on: Bool, _ bit: Int) { if on { pad.buttons |= UInt16(bit) } }
            add(g.dpad.up.isPressed, BRASA_UP); add(g.dpad.down.isPressed, BRASA_DOWN)
            add(g.dpad.left.isPressed, BRASA_LEFT); add(g.dpad.right.isPressed, BRASA_RIGHT)
            add(g.buttonA.isPressed, BRASA_A); add(g.buttonB.isPressed, BRASA_B)
            add(g.buttonX.isPressed, BRASA_X); add(g.buttonY.isPressed, BRASA_Y)
            add(g.leftShoulder.isPressed, BRASA_LB); add(g.rightShoulder.isPressed, BRASA_RB)
            add(g.leftThumbstickButton?.isPressed ?? false, BRASA_LS); add(g.rightThumbstickButton?.isPressed ?? false, BRASA_RS)
            add(g.buttonMenu.isPressed, BRASA_START); add(g.buttonOptions?.isPressed ?? false, BRASA_BACK)
            pad.left_trigger = max(pad.left_trigger, UInt8(g.leftTrigger.value * 255))
            pad.right_trigger = max(pad.right_trigger, UInt8(g.rightTrigger.value * 255))
            func axis(_ v: Float, _ touch: Int16) -> Int16 { touch != 0 ? touch : Int16(max(-1, min(1, v)) * 32767) }
            pad.lx = axis(g.leftThumbstick.xAxis.value, pad.lx); pad.ly = axis(g.leftThumbstick.yAxis.value, pad.ly)
            pad.rx = axis(g.rightThumbstick.xAxis.value, pad.rx); pad.ry = axis(g.rightThumbstick.yAxis.value, pad.ry)
        }
        brasa_set_pad(emu, 0, true, &pad)
    }

    /// Copia o quadro novo, se houver, e devolve o tamanho dele.
    func copyFrame(serial: inout UInt64, into buffer: UnsafeMutableRawBufferPointer) -> (width: Int, height: Int)? {
        var w: UInt32 = 0, h: UInt32 = 0
        return brasa_copy_frame(emu, &serial, buffer.baseAddress, buffer.count, &w, &h) ? (Int(w), Int(h)) : nil
    }

    private func refresh() {
        var stats = brasa_stats()
        brasa_get_stats(emu, &stats)
        let now = Date(), dt = now.timeIntervalSince(last.time)
        if dt > 0.1 {
            framesPerSecond = Int((Double(stats.frames - last.stats.frames) / dt).rounded())
            millionsPerSecond = Int(Double(stats.instructions - last.stats.instructions) / dt / 1e6)
            last = (now, stats)
        }
        if usingController, !GCController.controllers().contains(where: { $0.extendedGamepad != nil }) { usingController = false }

        let status = brasa_get_status(emu)
        var bytes = [CChar](repeating: 0, count: 8192)
        while case let n = brasa_take_log(emu, &bytes, bytes.count), n > 0 {
            log += String(decoding: bytes[..<n].map { UInt8(bitPattern: $0) }, as: UTF8.self)
        }
        if log.count > 60_000 { log = String(log.suffix(40_000)) }
        switch status {
        case BRASA_EXITED where state == .running: finish(.exited)
        case BRASA_FAULTED where state == .running: finish(.failed(String(cString: brasa_get_error(emu))))
        default: break
        }
    }

    private func finish(_ end: State) {
        state = end
        timer?.invalidate()
    }
}
