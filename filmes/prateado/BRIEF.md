# Prateado: o martelo e o espelho (16:9, pt-BR, ~3 min)

Filme feito com a skill `stick-figure-shorts`: personagens de cabeça redonda e membros de palito, desenhados em código (SVG + React no Remotion). Narração da ElevenLabs, com as legendas sincronizadas palavra por palavra. Nenhuma imagem foi gerada por IA.

É **ficção**. O Prateado, a Isabelle e a namorada são personagens inventados. Uma busca não encontrou nenhuma pessoa real conhecida como "Prateado" ligada a looksmaxxing.

- **Formato:** 1920×1080, 30 fps, ~190 s (5713 quadros), H.264 + AAC, mixagem em −14 LUFS.
- **Final:** pergunta ao espectador ("acha que a Isabelle tinha outra saída?").
- **Arquivos:** `out/prateado_v1.mp4`, `out/prateado_v1_sheet.jpg` (folha de contato, um quadro a cada 7,4 s) e o projeto em `../remotion/src/projects/prateado/` (`Film.tsx` com os planos, `chars.tsx` com o elenco, `sets.tsx` com os cenários).

## A história, em uma linha

Um cara obcecado por looksmaxxing desconta a raiva de si mesmo na namorada, emagrece, mas continua se vendo gordo no espelho. Então começa a bater um martelo no próprio rosto (bone smashing). Ele conhece a Isabelle, bate nela, e ela volta de madrugada e pega o martelo.

## Como a violência aparece

- **Agressões:** nunca aparece o golpe. Sobe a sombra do braço na parede e a imagem corta para o preto, com um baque abafado. Depois aparece a consequência (a mão no rosto, a caneca quebrada, o celular no chão).
- **A morte:** fica fora de quadro. A Isabelle pega o martelo da pia e a imagem fica no preto por 2,2 s, só com o som. Depois vêm o espelho rachado, o martelo no chão e a lâmpada balançando. Não há sangue nem corpo.
- **O bone smashing:** aparece como o que os médicos dizem que ele é (veja as fontes abaixo). O vídeo no celular faz a promessa ("o osso cresce mais forte"), e o filme desmente logo em seguida com o raio-X (fratura, nervo lesionado) e o rosto deformado pra sempre. Não há nenhuma instrução de técnica (onde bater, com que força, quantas vezes).
- **O final:** não diz que a Isabelle estava certa. Ela aparece sentada na calçada, com as mãos tremendo e a viatura parada, e o filme pergunta se ela tinha outra saída.

**Sugestão para a descrição do vídeo, se ele for publicado:** "Se você sofre violência, ligue 180 (Central de Atendimento à Mulher, gratuita, 24 h). Bone smashing não funciona e pode causar fraturas e lesões permanentes: não tente."

## Roteiro (como foi enviado à voz)

```
[calm, a little suspense] Um martelo. Uma pia. Um espelho.
E um cara que achava que ia consertar o próprio rosto na marretada.
Todo mundo chamava ele de Prateado.

Tudo começou com um celular... às três da manhã.
Vídeo atrás de vídeo. Caras de queixo quadrado dizendo que a vida só começa quando você fica bonito.
Eles chamavam isso de looksmaxxing.
O Prateado olhava pro espelho... e odiava o que via.
Ele era gordo. E achava que era por isso que ninguém olhava pra ele.

[quietly] Só que a raiva que ele sentia de si mesmo... ele descontava em quem estava perto.
Na namorada.
Uma vez. Depois outra.
Até que um dia ela fez a mala... e nunca mais voltou.

[calm, a little suspense] O Prateado decidiu que ia mudar.
Parou de comer direito. Corria de madrugada, sozinho.
A balança foi descendo. Cento e doze. Noventa. Setenta e quatro.
Ele ficou magro.
Mas o espelho continuava mostrando a mesma coisa pra ele.

Foi aí que ele achou outro tipo de vídeo.
Um cara dizia que, se você bater no osso do rosto, ele cresce mais forte.
Chamavam de bone smashing.
No dia seguinte, o Prateado comprou um martelo.

Toda noite, no banheiro, a mesma coisa.
Toc. Toc. Toc.
O rosto inchava. Ficava roxo.
E ele achava que aquilo era o osso ficando forte.

Não era.
Os médicos dizem que não existe prova nenhuma de que isso funcione.
O que existe é fratura. Nervo lesionado. Rosto deformado pra sempre.

Meses depois, numa festa, ele conheceu a Isabelle.
Ela ria das piadas dele. Ninguém nunca tinha rido das piadas dele.
Por umas semanas, o Prateado pareceu outra pessoa.
Mas não era.

Uma noite, ela pegou o celular dele... e viu os vídeos.
Ela disse: você precisa de ajuda.
E ele fez o que sempre fazia.
[quietly] Ele bateu nela.

A Isabelle não gritou. Não chorou.
Ela só ficou olhando pra ele.
E foi embora, em silêncio.

[calm, a little suspense] Naquela madrugada, o Prateado estava no banheiro de novo.
Martelo na mão. Olho no espelho.
A porta rangeu.
No reflexo, atrás dele... a Isabelle.
Ela pegou o martelo da pia.

O Prateado nunca mais se olhou no espelho.

De manhã, a rua estava cheia de luz azul e vermelha.
A Isabelle estava sentada na calçada. As mãos ainda tremendo.

O Prateado passou a vida inteira tentando ter um rosto mais forte.
Nunca tentou ser uma pessoa melhor.

[softly] E você... acha que a Isabelle tinha outra saída?
```

São 400 palavras (2229 caracteres).

## Voz e som

- **Voz:** ElevenLabs `eleven_v4`, voz **Brian** (`nPczCjzI2devNBz1zQrb`, voz padrão com português do Brasil). Uma take de 159,0 s pelo endpoint `with-timestamps`. Depois foram abertas 52 pausas dramáticas, somando 26,9 s, com `tools/add_pauses.py`. A ferramenta corta no meio dos silêncios reais da take e desloca os tempos das palavras. A narração final tem 185,9 s.
- **Legendas:** `words.ts`, gerado por `cues.py` a partir de `input/transcript_paused.json` (400 palavras, 136 blocos). A voz termina no quadro 5593.
- **Trilha:** sintetizada aqui mesmo (`tools/make_score.py`), sem API, porque a Music API da ElevenLabs exige plano pago. Usa piano abafado, arpejo frio, pad, drone grave e um pulso de coração, e segue as seções do filme. Fica mais quente na festa e em **silêncio total** no corte para o preto (159,8 → 162,1 s).
- **Efeitos novos** (ElevenLabs sound-generation, `tools/make_sfx.sh`, preparados com `tools/prep_sfx.sh`): toque do martelo, porta rangendo, porta fechando, caneca quebrando, baque abafado, martelo caindo no azulejo, interruptor, balança, passos de corrida, sirene, estalo, negatoscópio acendendo, deslizar do dedo, soco na mesa, zíper de mala, ambiência de festa e zumbido de lâmpada. Também reaproveita efeitos da biblioteca do filme do Neymar (whoosh, coração, braam, chime) e as ambiências de quarto e de cidade à noite.
- **Créditos ElevenLabs:** 4478 de 10000 usados no mês, somando os dois filmes.

## Fatos (o filme cita um só, sobre o bone smashing)

| O que o filme diz | Fonte | Como aparece na tela |
|---|---|---|
| Looksmaxxing é a tendência de "maximizar a aparência", popularizada no TikTok | [Wikipedia: Looksmaxxing](https://en.wikipedia.org/wiki/Looksmaxxing) | Vídeos verticais de caras de queixo quadrado no celular, com a legenda do app `#looksmaxxing` |
| Bone smashing é bater no próprio rosto esperando que o osso fique mais marcado | [American Academy of Dermatology](https://www.aad.org/member/clinical-quality/clinical-care/emerging-diseases/viral-trends/bonesmashing), [Healthline](https://www.healthline.com/health-news/bone-smashing-tiktok-trend-isnt-just-dangerous-it-doesnt-work) | O vídeo no celular: o cara com o martelo e o "osso" brilhando e crescendo (a promessa) |
| "Não existe prova nenhuma de que isso funcione" | AAD (baseia-se numa leitura errada da Lei de Wolff, sem evidência de eficácia); cirurgiã plástica ouvida pela [SBS](https://www.sbs.com.au/news/the-feed/article/looksmaxxing-why-people-are-hammering-their-faces-and-getting-height-surgery-in-the-quest-for-love/ozluozokw) ("não há estudos que mostrem que o trauma repetido produza um rosto esculpido") | O médico de jaleco balança a cabeça ao lado do raio-X |
| "Fratura. Nervo lesionado. Rosto deformado pra sempre." | [Mater (Austrália), abril de 2026](https://mater.org.au/about-us/news/mater-news/2026/april/mater-doctors-warn-of-dangers-of-bone-smashing-trend) (fraturas, lesão nervosa, desfiguração permanente); Healthline (lesões de nervo permanentes e irreversíveis) | A rachadura vermelha no raio-X, o nervo que acende e apaga, e no espelho o inchaço e a pálpebra caída que não voltam mais |

Os sites médicos estão bloqueados na rede desta sessão. Por isso as frases foram conferidas nos trechos citados pela busca, e não na página inteira. Antes de publicar, vale abrir os links.

## Elenco e cenários

- **Prateado:** jaqueta prateada (gradiente metálico), flat-top escuro e corrente no pescoço. A barriga vai de 1 a 0 ao longo do filme. Roxos, inchaço e pálpebra caída aparecem e ficam.
- **Isabelle:** vermelho, rabo de cavalo escuro.
- **A namorada:** verde-água, coque.
- **Figurantes:** o médico (jaleco e óculos), o "cara de queixo quadrado" dos vídeos (cabeça quadrada de verdade) e os passantes.
- **Cenários (`sets.tsx`), um ponto de luz em cada:**
  - banheiro com lâmpada nua e espelho, onde o reflexo mostra a porta atrás dele
  - o espelho de perto
  - quarto com janela e espelho de corpo inteiro
  - cozinha com luminária pendente
  - rua à noite, ao entardecer e ao amanhecer com viatura
  - festa
  - loja de ferramentas
  - consultório com negatoscópio
  - o celular de perto
  - a balança vista de cima
  - a pia de perto
  - a parede de sombras
- **Texto em cena, só em objetos:**
  - o relógio ("2:59" → "3:00")
  - o visor da balança (112 · 90 · 74)
  - a legenda do app no celular (`#looksmaxxing`, `#bonesmashing`)

## Planos (quadros da composição; frame = 15 + segundos × 30)

| Quadros | Narração | Imagem |
|---|---|---|
| 0–163 | Um martelo. Uma pia. Um espelho. | Insertos no banheiro escuro; a lâmpada acende no "espelho" |
| 163–400 | consertar o próprio rosto… Prateado | De costas na pia, pega o martelo; o reflexo de perto com roxos e a corrente brilhando |
| 400–800 | celular às três da manhã… looksmaxxing | Na cama, a luz do celular; o relógio vira 3:00; vídeos rolando; `#looksmaxxing` |
| 800–1080 | odiava o que via… ninguém olhava | O espelho do quarto; na rua, as pessoas passam sem olhar |
| 1080–1505 | a raiva… na namorada… nunca mais voltou | Soco na mesa; ela na porta; a sombra do braço, preto; a caneca quebra; ela sai com a mala |
| 1505–1908 | decidiu mudar… 112, 90, 74 | O punho fechado no espelho; o prato empurrado; a corrida; a balança descendo |
| 1908–2095 | ficou magro… a mesma coisa | Magro no quarto; **o reflexo continua gordo** |
| 2095–2528 | outro tipo de vídeo… comprou um martelo | O vídeo do martelo e do "osso"; `#bonesmashing`; a loja de ferramentas |
| 2528–2905 | Toc. Toc. Toc… roxo… ficando forte | A lâmpada acende; três toques no reflexo; o inchaço; ele sorri |
| 2905–3285 | Não era… fratura… deformado | O negatoscópio acende; o médico nega; a rachadura e o nervo; o rosto deformado |
| 3285–3718 | a festa, a Isabelle… Mas não era. | Ela se vira; os dois rindo; o banco ao entardecer; o sorriso dele esfria |
| 3718–4358 | viu os vídeos… bateu nela… em silêncio | Ela com o celular; "você precisa de ajuda"; a sombra, preto; o celular no chão; ela, firme; ele, suando; ela sai |
| 4358–4795 | banheiro de novo… a porta… a Isabelle… pegou o martelo | A lâmpada falhando; a porta abre no reflexo; ela aparece; a mão dela pega o martelo |
| 4795–4862 | (silêncio) | Preto: o baque e o martelo caindo no azulejo |
| 4862–4975 | nunca mais se olhou no espelho | O espelho rachado, o martelo no chão, a lâmpada balançando |
| 4975–5250 | luz azul e vermelha… calçada… mãos | Amanhecer com a viatura; ela sentada na calçada; as mãos tremendo |
| 5250–5485 | rosto mais forte… pessoa melhor | O fantasma em sépia batendo no rosto dentro do espelho rachado; a lâmpada apaga |
| 5485–5713 | E você… outra saída? | Close dela na calçada; ela levanta os olhos para a câmera |

## Licenças e cuidados

- **Áudio:** o plano gratuito da ElevenLabs não dá licença comercial para a voz e os efeitos. Para monetizar o vídeo, é preciso um plano pago, e aí vale regenerar a narração.
- **Remotion:** gratuito para pessoas físicas e empresas pequenas. Veja a licença do Remotion para os outros casos.
- **Conteúdo:** história de ficção com violência contra a mulher, automutilação e homicídio, tudo implícito. Para o YouTube, marque o vídeo como não indicado para crianças e use a sugestão de descrição acima.
