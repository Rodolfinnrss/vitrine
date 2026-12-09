import { Config } from "@remotion/cli/config";
// Este container não alcança o download do Chrome do Remotion: usa o headless shell que já vem instalado.
Config.setBrowserExecutable("/opt/pw-browsers/chromium_headless_shell");
