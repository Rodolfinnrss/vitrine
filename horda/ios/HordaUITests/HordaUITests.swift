import XCTest

/// Joga como uma pessoa: arrasta para começar, busca placas +1, manda soldados à torre e pausa.
final class HordaUITests: XCTestCase {
    private func foto(_ nome: String) {
        let anexo = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        anexo.name = nome
        anexo.lifetime = .keepAlways
        add(anexo)
    }

    private func arrasta(_ app: XCUIApplication, de: CGFloat, para: CGFloat, segura: TimeInterval) {
        let inicio = app.coordinate(withNormalizedOffset: CGVector(dx: de, dy: 0.62))
        let fim = app.coordinate(withNormalizedOffset: CGVector(dx: para, dy: 0.62))
        inicio.press(forDuration: 0.05, thenDragTo: fim, withVelocity: .fast, thenHoldForDuration: segura)
    }

    func testJogar() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.staticTexts["Arraste para jogar"].waitForExistence(timeout: 90), "o jogo não carregou")
        sleep(2)
        foto("1-inicio")

        arrasta(app, de: 0.5, para: 0.52, segura: 4)
        XCTAssertFalse(app.staticTexts["Arraste para jogar"].exists, "a partida não começou")
        foto("2-portao")
        arrasta(app, de: 0.8, para: 0.1, segura: 2)
        foto("3-placas")
        arrasta(app, de: 0.05, para: 0.98, segura: 3)
        foto("4-torre")

        app.buttons["Pausar"].tap()
        XCTAssertTrue(app.buttons["Continuar"].waitForExistence(timeout: 10), "a pausa não abriu")
        foto("5-pausa")
        app.buttons["Continuar"].tap()
        XCTAssertTrue(app.buttons["Continuar"].waitForNonExistence(withTimeout: 10), "a pausa não fechou")
    }
}
