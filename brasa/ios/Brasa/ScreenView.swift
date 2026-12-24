import MetalKit
import SwiftUI

/// A tela do console, desenhada com Metal e ajustada sem distorcer a proporção.
struct ScreenView: UIViewRepresentable {
    let session: EmulatorSession
    let smooth: Bool

    func makeCoordinator() -> Renderer { Renderer(session: session) }

    func makeUIView(context: Context) -> MTKView {
        let view = MTKView(frame: .zero, device: context.coordinator.device)
        view.preferredFramesPerSecond = 60
        view.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 1)
        view.delegate = context.coordinator
        view.isUserInteractionEnabled = false
        return view
    }

    func updateUIView(_ view: MTKView, context: Context) { context.coordinator.smooth = smooth }

    final class Renderer: NSObject, MTKViewDelegate {
        let device = MTLCreateSystemDefaultDevice()
        var smooth = true
        private let session: EmulatorSession
        private let queue: MTLCommandQueue?
        private var pipeline: MTLRenderPipelineState?
        private var texture: MTLTexture?
        private var serial: UInt64 = 0
        private let pixels = UnsafeMutableRawBufferPointer.allocate(byteCount: Int(BRASA_FRAME_CAPACITY), alignment: 16)

        // Compilado ao abrir, para o projeto não depender do pacote extra de ferramentas do Metal.
        private static let shader = """
        #include <metal_stdlib>
        using namespace metal;
        struct V { float4 pos [[position]]; float2 uv; };
        vertex V vmain(uint i [[vertex_id]], constant float2& scale [[buffer(0)]]) {
            float2 p = float2(i & 1, i >> 1);
            return { float4((p * 2 - 1) * scale, 0, 1), float2(p.x, 1 - p.y) };
        }
        fragment float4 fmain(V in [[stage_in]], texture2d<float> t [[texture(0)]], constant bool& smooth [[buffer(0)]]) {
            constexpr sampler soft(filter::linear), hard(filter::nearest);
            return float4((smooth ? t.sample(soft, in.uv) : t.sample(hard, in.uv)).rgb, 1);
        }
        """

        init(session: EmulatorSession) {
            self.session = session
            queue = device?.makeCommandQueue()
            super.init()
            guard let device, let library = try? device.makeLibrary(source: Self.shader, options: nil) else { return }
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = library.makeFunction(name: "vmain")
            d.fragmentFunction = library.makeFunction(name: "fmain")
            d.colorAttachments[0].pixelFormat = .bgra8Unorm
            pipeline = try? device.makeRenderPipelineState(descriptor: d)
        }
        deinit { pixels.deallocate() }

        func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

        func draw(in view: MTKView) {
            session.sendInput()
            if let (w, h) = session.copyFrame(serial: &serial, into: pixels) {
                // Uma textura nova por quadro: a anterior pode ainda estar em uso pela GPU.
                let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: w, height: h, mipmapped: false)
                texture = device?.makeTexture(descriptor: d)
                texture?.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: pixels.baseAddress!, bytesPerRow: w * 4)
            }
            guard let pass = view.currentRenderPassDescriptor, let drawable = view.currentDrawable,
                  let buffer = queue?.makeCommandBuffer(), let encoder = buffer.makeRenderCommandEncoder(descriptor: pass) else { return }
            if let texture, let pipeline, view.drawableSize.width > 0, view.drawableSize.height > 0 {
                let screen = Float(view.drawableSize.width / view.drawableSize.height)
                let image = Float(texture.width) / Float(texture.height)
                var scale = SIMD2<Float>(min(1, image / screen), min(1, screen / image))
                var smooth = self.smooth
                encoder.setRenderPipelineState(pipeline)
                encoder.setVertexBytes(&scale, length: MemoryLayout.size(ofValue: scale), index: 0)
                encoder.setFragmentBytes(&smooth, length: 1, index: 0)
                encoder.setFragmentTexture(texture, index: 0)
                encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
            }
            encoder.endEncoding()
            buffer.present(drawable)
            buffer.commit()
        }
    }
}
