/* DroidLink: entrada no Homebrew Launcher do ps5-payload-websrv.
   Clique: conecta ao último Android usado (salvo em
   /data/droidlink/droidlink.ini). As opções permitem informar outro IP ou
   trocar o layout do teclado. */

async function main() {
    const PAYLOAD = window.workingDir + '/eboot.elf';

    function launch(args) {
        return args && args.length ? { path: PAYLOAD, args: args }
                                   : { path: PAYLOAD };
    }

    async function askAddress(extra) {
        const addr = prompt('IP do Android com o servidor VNC ligado ' +
                            '(ex.: 192.168.0.20 ou 192.168.0.20:5900)');
        if (!addr || !addr.trim()) {
            return null;
        }
        const pw = prompt('Senha VNC (deixe em branco se não tiver)');
        let args = [addr.trim()];
        if (pw) {
            args.push('-p', pw);
        }
        return launch(args.concat(extra || []));
    }

    return {
        mainText: 'DroidLink',
        secondaryText: 'Android no PS5 com mouse e teclado',
        onclick: async () => launch([]),
        options: [
            {
                text: 'Conectar a outro Android (IP)...',
                onclick: async () => askAddress([])
            },
            {
                text: 'Usar teclado ABNT2 (brasileiro)',
                onclick: async () => launch(['-l', 'abnt2'])
            },
            {
                text: 'Usar teclado US (americano)',
                onclick: async () => launch(['-l', 'us'])
            },
            {
                text: 'Mouse mais rápido (2x)',
                onclick: async () => launch(['-s', '2'])
            }
        ]
    };
}
