#!/usr/bin/env python3
# Testes do montador de app e do analisador de log (sem PS5: um "motor" falso).
import io
import json
import os
import shutil
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

aqui = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(aqui))
import analisar_log  # noqa: E402
import criar_app  # noqa: E402

PARAM = {
    "conceptId": "00000", "contentId": "UP9000-PPSA26371_00-GEOMETRYDASHLITE", "downloadDataSize": 4096,
    "localizedParameters": {"defaultLanguage": "en-US", "en-US": {"titleName": "Geometry Dash Lite"}},
    "titleId": "PPSA26371", "masterVersion": "01.00",
}


class CriarApp(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        m = self.motor = os.path.join(self.tmp, "PPSA26371")
        os.makedirs(os.path.join(m, "sce_sys"))
        os.makedirs(os.path.join(m, "game"))
        os.makedirs(os.path.join(m, "data", "games"))
        os.makedirs(os.path.join(m, "assets"))
        for nome, dado in (("eboot.bin", b"\x7fELF motor"), ("assets/ui.bin", b"ui"), ("touchmap.txt", b"x"),
                           ("android.log", b"log"), ("single_game.txt", b"com.robtopx.geometryjumplite\n"),
                           ("kbmap.txt", b"joystick 1 1 1\n"), ("kbm_off.txt", b""),
                           ("game/GD.apk", b"apk"), ("sce_sys/icon0.png", b"png"), ("sce_sys/pic0.dds", b"dds")):
            with open(os.path.join(m, nome), "wb") as f:
                f.write(dado)
        with open(os.path.join(m, "sce_sys", "param.json"), "w") as f:
            json.dump(PARAM, f)
        self.jogo = os.path.join(self.tmp, "FreeFire.xapk")
        with open(self.jogo, "wb") as f:
            f.write(b"PK\x03\x04 jogo")

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def roda(self, *args):
        with redirect_stdout(io.StringIO()) as s:
            saida = criar_app.main([self.motor, "--saida", os.path.join(self.tmp, "dist"), *args])
        return saida, s.getvalue()

    def test_monta_app(self):
        saida, _ = self.roda("--jogo", self.jogo)
        self.assertTrue(saida.endswith("PPSA26390"))
        with open(os.path.join(saida, "eboot.bin"), "rb") as f:
            self.assertEqual(f.read(), b"\x7fELF motor")
        self.assertTrue(os.path.isfile(os.path.join(saida, "assets", "ui.bin")))
        # o que era do outro jogo ficou de fora
        for nome in ("android.log", "data", "game/GD.apk", "kbm_off.txt"):
            self.assertFalse(os.path.exists(os.path.join(saida, nome)), nome)
        # os layouts (DualSense, teclado e mouse) são os do Free Fire, não os do app de origem
        with open(os.path.join(saida, "touchmap.txt"), encoding="utf-8") as f:
            self.assertIn("stick 300 800 130", f.read())
        with open(os.path.join(saida, "kbmap.txt"), encoding="utf-8") as f:
            self.assertIn("joystick 300 800 130", f.read())
        self.assertEqual(os.listdir(os.path.join(saida, "game")), ["FreeFire.xapk"])
        with open(os.path.join(saida, "single_game.txt")) as f:
            self.assertEqual(f.read(), "com.dts.freefireth\n")
        with open(os.path.join(saida, "sce_sys", "param.json"), encoding="utf-8") as f:
            p = json.load(f)
        self.assertEqual(p["titleId"], "PPSA26390")
        self.assertEqual(p["contentId"], "UP9000-PPSA26390_00-FREEFIREHYDROID1")
        self.assertEqual(p["conceptId"], "26390")
        self.assertEqual(p["localizedParameters"]["en-US"]["titleName"], "Free Fire (Hydroid)")
        self.assertEqual(p["downloadDataSize"], 0)
        self.assertEqual(p["masterVersion"], "01.00")  # o resto fica como estava
        from PIL import Image
        with Image.open(os.path.join(saida, "sce_sys", "icon0.png")) as ic:
            self.assertEqual(ic.size, (512, 512))
        # o motor de origem não foi tocado
        self.assertTrue(os.path.isfile(os.path.join(self.motor, "touchmap.txt")))
        with open(os.path.join(self.motor, "sce_sys", "param.json")) as f:
            self.assertEqual(json.load(f)["titleId"], "PPSA26371")

    def test_fundo_dds(self):
        try:
            import etcpak  # noqa: F401
        except ImportError:
            self.skipTest("sem etcpak")
        import struct
        saida, _ = self.roda()
        for nome in ("pic0.dds", "pic1.dds"):
            with open(os.path.join(saida, "sce_sys", nome), "rb") as f:
                d = f.read()
            self.assertEqual(d[:4], b"DDS ")
            tam, _flags, h, w = struct.unpack_from("<IIII", d, 4)
            self.assertEqual((tam, w, h), (124, 3840, 2160))
            self.assertEqual(d[84:88], b"DX10")
            self.assertEqual(struct.unpack_from("<I", d, 128)[0], 98)  # BC7_UNORM
            self.assertEqual(len(d), 148 + (3840 // 4) * (2160 // 4) * 16)

    def test_max(self):
        saida, _ = self.roda("--max")
        self.assertTrue(saida.endswith("PPSA26391"))
        with open(os.path.join(saida, "single_game.txt")) as f:
            self.assertEqual(f.read(), "com.dts.freefiremax\n")
        self.assertEqual(os.listdir(os.path.join(saida, "game")), [])

    def test_recusa_pasta_sem_eboot(self):
        os.remove(os.path.join(self.motor, "eboot.bin"))
        with self.assertRaises(SystemExit):
            self.roda()

    def test_recusa_extensao(self):
        with self.assertRaises(SystemExit):
            self.roda("--jogo", os.path.join(self.tmp, "jogo.zip"))

    def test_game_json_valido(self):
        for max_ in (False, True):
            self.assertEqual(criar_app.valida(criar_app.le_jogo_json(max_)), [])


class AnalisarLog(unittest.TestCase):
    def setUp(self):
        self.log = os.path.join(aqui, "exemplo_android.log")

    def texto(self, *args):
        with redirect_stdout(io.StringIO()) as s:
            analisar_log.main([self.log, *args])
        return s.getvalue()

    def test_ultima_abertura(self):
        t = self.texto()
        self.assertIn("abertura 2 de 2", t)
        self.assertIn("jogo: com.dts.freefireth versão 1.108.1", t)
        self.assertIn("motor: Unity", t)
        self.assertIn("estágio: 4/6 travou", t)
        self.assertIn("com/garena/msdk/GGPlatform.init(Landroid/app/Activity;)V  ×2", t)
        self.assertIn("com/garena/msdk/GGLoginSession.getSession()Ljava/lang/Object;  ×1", t)
        self.assertIn("android/os/Build.getSerial()Ljava/lang/String;", t)
        self.assertIn("__system_property_read_callback", t)
        self.assertIn("version.ggblueshark.com:443  ×2", t)
        self.assertIn("CRASH: sinal 11 SIGSEGV", t)
        self.assertIn("UnityMain: libil2cpp.so+0x1234", t)
        self.assertNotIn("No game file", t.split("últimas linhas:")[0])

    def test_todas(self):
        t = self.texto("--todas")
        self.assertIn("abertura 1 de 2", t)
        self.assertIn("estágio: 1/6 sem jogo", t)

    def test_estagios(self):
        def est(linhas):
            return analisar_log.estagio(analisar_log.analisa(linhas))[0]
        self.assertEqual(est(["apk: ready in 1 s (0 libraries)"]), "2/6 sem arm64")
        self.assertEqual(est(["apk: package a.b, base x, 0 split(s)"]), "3/6 motor")
        self.assertEqual(est(["Android: Unity game from the APK"]), "5/6 carregando")
        self.assertEqual(est(["Android: Unity game from the APK",
                              "unity: 31.5 fps, slowest frame 80 ms, 3 frames over 34 ms"]), "6/6 rodando")


if __name__ == "__main__":
    unittest.main()
