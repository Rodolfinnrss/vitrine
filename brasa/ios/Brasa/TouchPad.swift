import SwiftUI

/// Controles na tela. Uma única view cuida de todos os dedos, para dar para
/// escorregar de um botão a outro e usar alavanca, botão e gatilho juntos.
struct TouchPad: UIViewRepresentable {
    let session: EmulatorSession
    let haptics: Bool

    func makeUIView(context: Context) -> TouchPadView { TouchPadView() }
    func updateUIView(_ view: TouchPadView, context: Context) {
        view.haptics = haptics
        view.onChange = { [weak session] in session?.setTouch($0) }
    }
    static func dismantleUIView(_ view: TouchPadView, coordinator: ()) { view.releaseAll() }
}

final class TouchPadView: UIView {
    var haptics = true
    var onChange: ((brasa_pad) -> Void)?

    private enum Control: Hashable { case leftStick, rightStick, dpad, button(Int), leftTrigger, rightTrigger }
    private struct Item {
        let control: Control; let frame: CGRect; let label: String; let round: Bool
        var spokenName: String {
            switch control {
            case .leftStick: "Alavanca esquerda"
            case .rightStick: "Alavanca direita"
            case .dpad: "Direcional"
            default: "Botão \(label)"
            }
        }
    }

    private var items: [Item] = []
    private var touches: [UITouch: Control?] = [:]
    private var sticks: [Control: CGVector] = [:]  // -1...1, Y para baixo
    private var pressed: Set<Control> = []
    private var dpadBits = 0
    private let feedback = UIImpactFeedbackGenerator(style: .light)
    private let ink = UIColor(red: 1, green: 0.9, blue: 0.8, alpha: 1)
    private let hot = UIColor(red: 1, green: 0.48, blue: 0.16, alpha: 1)

    override init(frame: CGRect) {
        super.init(frame: frame)
        isMultipleTouchEnabled = true
        isOpaque = false
        contentMode = .redraw
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) não é usado") }

    // MARK: posições

    override func layoutSubviews() {
        super.layoutSubviews()
        let r = bounds.inset(by: safeAreaInsets)
        let wide = bounds.width > bounds.height
        // Medidas pensadas para um iPhone de 6,1"; em telas maiores crescem até 40%.
        let k = min(1.4, max(0.8, wide ? r.height / 372 : min(r.width / 393, r.height / 500)))
        func box(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> CGRect {
            CGRect(x: x - w * k / 2, y: y - h * k / 2, width: w * k, height: h * k)
        }
        let left = r.minX + 80 * k, right = r.maxX - 80 * k
        let upper = wide ? r.minY + 112 * k : r.minY + r.height * 0.36
        let lower = wide ? r.maxY - 78 * k : r.minY + r.height * 0.72
        // Na vertical, a alavanca e os botões principais ficam em cima, perto do polegar.
        let main = wide ? lower : upper, second = wide ? upper : lower
        let topY = r.minY + 28 * k, midX = r.midX, bottomY = r.maxY - 22 * k

        items = [
            Item(control: .leftStick, frame: box(left, main, 128, 128), label: "", round: true),
            Item(control: .rightStick, frame: box(right, second, 96, 96), label: "", round: true),
            Item(control: .dpad, frame: box(left, second, 104, 104), label: "", round: true),
            Item(control: .button(Int(BRASA_A)), frame: box(right, main + 44 * k, 52, 52), label: "A", round: true),
            Item(control: .button(Int(BRASA_B)), frame: box(right + 44 * k, main, 52, 52), label: "B", round: true),
            Item(control: .button(Int(BRASA_X)), frame: box(right - 44 * k, main, 52, 52), label: "X", round: true),
            Item(control: .button(Int(BRASA_Y)), frame: box(right, main - 44 * k, 52, 52), label: "Y", round: true),
            Item(control: .leftTrigger, frame: box(r.minX + 44 * k, topY, 68, 40), label: "LT", round: false),
            Item(control: .button(Int(BRASA_LB)), frame: box(r.minX + 120 * k, topY, 68, 40), label: "LB", round: false),
            Item(control: .rightTrigger, frame: box(r.maxX - 44 * k, topY, 68, 40), label: "RT", round: false),
            Item(control: .button(Int(BRASA_RB)), frame: box(r.maxX - 120 * k, topY, 68, 40), label: "RB", round: false),
            Item(control: .button(Int(BRASA_BACK)), frame: box(midX - 46 * k, bottomY, 76, 30), label: "BACK", round: false),
            Item(control: .button(Int(BRASA_START)), frame: box(midX + 46 * k, bottomY, 76, 30), label: "START", round: false),
        ]
        accessibilityElements = items.map { item in
            let element = UIAccessibilityElement(accessibilityContainer: self)
            element.accessibilityLabel = item.spokenName
            element.accessibilityTraits = [.button, .allowsDirectInteraction]
            element.accessibilityFrameInContainerSpace = item.frame
            return element
        }
        setNeedsDisplay()
    }

    private func control(at p: CGPoint) -> Control? {
        // O alvo é um pouco maior que o desenho; no empate vale o centro mais próximo.
        items.filter { $0.frame.insetBy(dx: -12, dy: -12).contains(p) }
            .min { hypot($0.frame.midX - p.x, $0.frame.midY - p.y) < hypot($1.frame.midX - p.x, $1.frame.midY - p.y) }?.control
    }

    // MARK: toques

    override func touchesBegan(_ new: Set<UITouch>, with event: UIEvent?) {
        for t in new { touches[t] = .some(control(at: t.location(in: self))) }
        update()
    }
    override func touchesMoved(_ moved: Set<UITouch>, with event: UIEvent?) {
        for t in moved {
            switch touches[t] ?? nil {
            case .leftStick, .rightStick, .dpad: break  // a alavanca segue o dedo mesmo fora do círculo
            default:
                let next = control(at: t.location(in: self))
                if case .button? = next { touches[t] = .some(next) }
                else if next == nil || next == .leftTrigger || next == .rightTrigger { touches[t] = .some(next) }
            }
        }
        update()
    }
    override func touchesEnded(_ ended: Set<UITouch>, with event: UIEvent?) { for t in ended { touches[t] = nil }; update() }
    override func touchesCancelled(_ ended: Set<UITouch>, with event: UIEvent?) { touchesEnded(ended, with: event) }

    func releaseAll() { touches = [:]; update() }

    private func update() {
        var now: Set<Control> = [], tilt: [Control: CGVector] = [:], bits = 0
        for case let (touch, control?) in touches {
            now.insert(control)
            guard let frame = items.first(where: { $0.control == control })?.frame else { continue }
            let p = touch.location(in: self)
            var v = CGVector(dx: (p.x - frame.midX) / (frame.width * 0.42), dy: (p.y - frame.midY) / (frame.height * 0.42))
            let size = hypot(v.dx, v.dy)
            switch control {
            case .leftStick, .rightStick:
                if size > 1 { v.dx /= size; v.dy /= size }
                tilt[control] = v
            case .dpad where size > 0.3:  // oito direções
                if v.dx < -0.38 * size { bits |= Int(BRASA_LEFT) }
                if v.dx > 0.38 * size { bits |= Int(BRASA_RIGHT) }
                if v.dy < -0.38 * size { bits |= Int(BRASA_UP) }
                if v.dy > 0.38 * size { bits |= Int(BRASA_DOWN) }
            default: break
            }
        }
        if haptics, !now.subtracting(pressed).isEmpty || (bits != dpadBits && bits != 0) { feedback.impactOccurred(intensity: 0.7) }
        pressed = now; sticks = tilt; dpadBits = bits

        var pad = brasa_pad()
        var buttons = bits
        for case let .button(bit) in now { buttons |= bit }
        pad.buttons = UInt16(buttons)
        pad.left_trigger = now.contains(.leftTrigger) ? 255 : 0
        pad.right_trigger = now.contains(.rightTrigger) ? 255 : 0
        func axis(_ v: CGFloat?) -> Int16 { Int16((v ?? 0) * 32767) }
        pad.lx = axis(tilt[.leftStick]?.dx); pad.ly = axis(tilt[.leftStick].map { -$0.dy })
        pad.rx = axis(tilt[.rightStick]?.dx); pad.ry = axis(tilt[.rightStick].map { -$0.dy })
        onChange?(pad)
        setNeedsDisplay()
    }

    // MARK: desenho

    override func draw(_ rect: CGRect) {
        for item in items {
            let on = pressed.contains(item.control)
            switch item.control {
            case .leftStick, .rightStick: drawStick(item.frame, sticks[item.control] ?? .zero, on)
            case .dpad: drawDpad(item.frame)
            default:
                let shape = UIBezierPath(roundedRect: item.frame, cornerRadius: item.round ? item.frame.height / 2 : 12)
                plate(shape, on)
                let size = item.round ? item.frame.height * 0.42 : min(15, item.frame.height * 0.4)
                let text = NSAttributedString(string: item.label, attributes: [
                    .font: UIFont.systemFont(ofSize: size, weight: .bold), .foregroundColor: on ? UIColor.black : ink,
                ])
                let s = text.size()
                text.draw(at: CGPoint(x: item.frame.midX - s.width / 2, y: item.frame.midY - s.height / 2))
            }
        }
    }
    private func plate(_ path: UIBezierPath, _ on: Bool) {
        (on ? hot : UIColor(white: 0.12, alpha: 0.75)).setFill(); path.fill()
        ink.withAlphaComponent(on ? 0.9 : 0.35).setStroke(); path.lineWidth = 1.5; path.stroke()
    }
    private func drawStick(_ f: CGRect, _ v: CGVector, _ on: Bool) {
        plate(UIBezierPath(ovalIn: f), false)
        let r = f.width * 0.24, c = CGPoint(x: f.midX + v.dx * f.width * 0.26, y: f.midY + v.dy * f.width * 0.26)
        let knob = UIBezierPath(ovalIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r))
        (on ? hot : ink.withAlphaComponent(0.6)).setFill(); knob.fill()
    }
    private func drawDpad(_ f: CGRect) {
        plate(UIBezierPath(ovalIn: f), false)
        let r = f.width * 0.32, s = f.width * 0.1
        for (bit, dx, dy) in [(BRASA_UP, 0.0, -1.0), (BRASA_DOWN, 0, 1), (BRASA_LEFT, -1, 0), (BRASA_RIGHT, 1, 0)] as [(Int, CGFloat, CGFloat)] {
            let c = CGPoint(x: f.midX + dx * r, y: f.midY + dy * r)
            let arrow = UIBezierPath()
            arrow.move(to: CGPoint(x: c.x + dx * s, y: c.y + dy * s))
            arrow.addLine(to: CGPoint(x: c.x - dx * s * 0.6 - dy * s, y: c.y - dy * s * 0.6 - dx * s))
            arrow.addLine(to: CGPoint(x: c.x - dx * s * 0.6 + dy * s, y: c.y - dy * s * 0.6 + dx * s))
            arrow.close()
            (dpadBits & bit != 0 ? hot : ink.withAlphaComponent(0.7)).setFill(); arrow.fill()
        }
    }
}
