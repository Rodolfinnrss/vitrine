import XCTest

/// Usa o app como uma pessoa usaria. As capturas ficam anexadas ao resultado.
final class BrasaUITests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        app.launch()
    }
    override func tearDown() { XCUIDevice.shared.orientation = .portrait }

    private func open(_ name: String) {
        let row = app.buttons.containing(NSPredicate(format: "label CONTAINS %@", name)).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 20), "\(name) não está na biblioteca")
        row.tap()
    }
    private func photo(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())  // a do app sai cortada com a tela deitada
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
    private func assertLog(contains text: String) {
        app.buttons["Ver registro"].tap()
        let line = app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
        XCTAssertTrue(line.waitForExistence(timeout: 10), "O registro não tem: \(text)")
    }

    func testJogarComOToque() {
        photo("1-biblioteca")
        open("Faísca")
        let a = app.buttons["Botão A"]
        XCTAssertTrue(a.waitForExistence(timeout: 20), "Os controles não apareceram")
        XCTAssertTrue(a.isHittable)
        sleep(2)
        photo("2-abertura")

        a.press(forDuration: 0.4)
        let stick = app.buttons["Alavanca esquerda"].coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        stick.press(forDuration: 0.1, thenDragTo: stick.withOffset(CGVector(dx: 50, dy: -20)), withVelocity: .slow, thenHoldForDuration: 0.6)
        photo("3-jogando")

        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(a.waitForExistence(timeout: 10))
        sleep(2)
        XCTAssertTrue(a.isHittable && app.buttons["Botão LT"].isHittable && app.buttons["Direcional"].isHittable)
        a.press(forDuration: 0.4)
        sleep(1)
        photo("4-deitado")

        app.buttons["Pausar"].tap()
        XCTAssertTrue(app.buttons["Continuar"].waitForExistence(timeout: 5))
        photo("5-pausa")
        assertLog(contains: "Partida iniciada")  // o toque chegou até o jogo
        app.buttons["Fechar"].tap()
        app.buttons["Sair"].tap()
        XCTAssertTrue(app.buttons["Importar"].waitForExistence(timeout: 10))
    }

    func testAutoteste() {
        open("Autoteste")
        XCTAssertTrue(app.staticTexts["O programa terminou"].waitForExistence(timeout: 60))
        photo("6-autoteste")
        assertLog(contains: "RESULTADO: 0 de 38 com falha")
    }

    func testAjustes() {
        app.buttons["Ajustes"].tap()
        XCTAssertTrue(app.switches["Vibrar ao tocar"].waitForExistence(timeout: 10))
        photo("7-ajustes")
    }
}
