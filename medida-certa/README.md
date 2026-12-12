# Medida Certa · Satélite Rolamentos

Catálogo da **Satélite Rolamentos** (logo e cores azul royal e vermelho da fachada).
App de navegador (feito para iPhone) que identifica a peça **pela medida**:
rolamentos, retentores, cruzetas, trizetas, mancais, selos mecânicos, correias e buchas.

Você digita as medidas tiradas com o paquímetro e o app mostra a peça **exata** ou a **mais próxima**,
com um desenho técnico cotado e a diferença de cada medida. Também tem tutorial de como medir cada peça
e um estoque próprio para cadastrar o que o catálogo não tem.

## O que tem dentro

| Categoria | Séries | Peças |
|---|---|---|
| Rolamentos | rígidos 60, 62, 63, 64, 68, 69, 160, miniaturas e MR; contato angular 70, 72, 73, 32, 33; autocompensadores 12, 13, 22, 23; rolos cilíndricos NU/NJ/NUP; rolos cônicos 302, 303, 313, 320, 322, 323, 330, 332 e conjuntos em polegada (LM11949/10…); rolos esféricos 213, 222, 223, 230, 231, 232; axiais 511, 512, 513; agulhas HK e NA49; inserts UC2, UC3 e UC em polegada | 978 |
| Retentores | DIN 3760 e medidas comerciais, eixo de 6 a 500 mm | 202 |
| Cruzetas | Spicer 1310, 1330, 1350, 1410, 1480, 1550 e medida comercial | 7 |
| Trizetas | sem norma única: o app gera a descrição de compra e acha as do seu estoque | – |
| Mancais | UCP, UCF, UCFL (furo métrico e polegada) e caixas SN | 160 |
| Selos mecânicos | por diâmetro de eixo e tipo construtivo (mola cônica, fole, multimolas, cartucho) | 148 |
| Correias | V clássicas Z/A/B/C/D/E, estreitas SPZ/SPA/SPB/SPC/3V/5V/8V, Poly-V (calcula 6PK1045 etc.), sincronizadas (MXL, XL, L, H, T5, T10, AT, HTD, GT2) | 729 |
| Buchas | de fixação H2, H3, H23; Taper-Lock 1008 a 5050; autolubrificantes DU/PAP ISO 3547 | 195 |

Total: 2.419 peças. As medidas seguem as normas ISO/DIN e tabelas usuais de fabricantes.
**Confirme sempre no catálogo do fabricante antes de comprar.**

## Usar o iPhone como servidor

1. Instale o app gratuito **a-Shell** na App Store.
2. No a-Shell, baixe o servidor:
   ```
   curl -LO https://raw.githubusercontent.com/Rodolfinnrss/vitrine/main/medida-certa/iphone.py
   ```
3. Ligue o servidor (na primeira vez ele baixa o app sozinho):
   ```
   python3 iphone.py
   ```
4. No Safari, abra `http://localhost:8080`, toque em **Compartilhar** e em **Adicionar à Tela de Início**.
   Abra pelo ícone uma vez com o servidor ligado: depois disso ele abre mesmo sem internet (cache offline).
5. Outros aparelhos no mesmo Wi-Fi abrem o endereço que o a-Shell mostra, como `http://192.168.0.15:8080`.

O iOS pausa o a-Shell quando ele sai da tela; para servir outros aparelhos, deixe-o aberto.
Para atualizar: `python3 iphone.py atualizar`.

Em computador funciona igual: `python3 iphone.py` dentro desta pasta.

## Arquivos

- `index.html`, `app.css`, `app.js`: interface
- `data.js`: base de dados (medidas em mm)
- `fig.js`: desenhos técnicos em SVG
- `sw.js`, `manifest.webmanifest`, ícones: app instalável e offline
- `iphone.py`: baixa/atualiza e serve o app

O estoque cadastrado fica salvo no navegador (localStorage). Use **Estoque → Copiar backup** para guardar.
