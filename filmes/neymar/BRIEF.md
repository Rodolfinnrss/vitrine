# Neymar: a vida em 70 segundos (16:9, pt-BR)

Filme feito com a skill `stick-figure-shorts`: personagens de cabeça redonda e membros de palito, desenhados em código (SVG + React no Remotion). Narração da ElevenLabs, com as legendas sincronizadas palavra por palavra. Nenhuma imagem foi gerada por IA.

- **Formato:** 1920×1080, 30 fps, 69,8 s (2095 quadros), H.264 + AAC, mixagem em −14 LUFS.
- **Final:** pergunta ao espectador ("qual foi o maior momento do Neymar?").
- **Arquivos:** `out/neymar_v1.mp4`, `out/neymar_v1_sheet.jpg` (folha de contato) e o projeto em `../neymar-film/src/projects/neymar/`.

## Roteiro (como foi enviado à voz)

```
[calm, a little suspense] Você tem onze anos e uma bola na areia de São Vicente. Seu nome? Neymar Júnior.
O Santos abre a porta. Aos dezessete, você estreia no Pacaembu.
Dois anos depois, levanta a Libertadores. A primeira do clube desde Pelé.
[excited] Aí vem o Barcelona. Em Berlim, você faz o último gol da final da Champions.
[quietly] Mas na Copa em casa... um joelho nas suas costas. Vértebra fraturada. Você fica fora do sete a um.
[hopeful] Dois anos depois, no Maracanã, o último pênalti é seu... Ouro.
Paris paga duzentos e vinte e dois milhões de euros. A transferência mais cara da história.
Em dois mil e vinte e três, você passa Pelé em gols oficiais pela Seleção. Semanas depois, o joelho rompe.
Você volta pra casa. Pro Santos.
[softly] Em dois mil e vinte e seis, sua quarta Copa. Um pênalti, o gol oitenta... e a eliminação.
Tentei... agora acabou.
E pra você... qual foi o maior momento do Neymar?
```

São 157 palavras. Os números estão escritos por extenso para a voz não errar.

## Voz e som

- **Voz:** ElevenLabs `eleven_v4`, voz **Brian** (`nPczCjzI2devNBz1zQrb`). É uma voz padrão, com português do Brasil verificado pela ElevenLabs. Foi gerada uma única take (60,2 s) pelo endpoint `with-timestamps`, que já devolve os tempos de cada palavra.
  - O plano gratuito não pode usar vozes brasileiras da biblioteca pela API. Num plano pago, "Lucas" (`GIuLCSVfgJaUuh7hYOY8`) ou "Victor Power" (`YNOujSUmHtgN6anjqXPf`) teriam sotaque nativo.
- **Pausas:** a voz quase ignorou as reticências. Então `tools/add_pauses.py` abriu 14 pausas, somando 5,5 s, em silêncios reais da take, sem cortar sílabas. Os tempos das palavras foram deslocados junto. Resultado: 65,6 s, normalizados para −16 LUFS antes da mixagem.
- **Efeitos:** 20 efeitos gerados com a ElevenLabs (`tools/make_sfx.sh`) e aparados no primeiro impacto. São eles: chute, rede, torcida (explosão, lamento e fundo), apito, impacto, braam, portão, ondas, avião, dinheiro, sino, coração, embaixadinha, flashes, TV, armário e bola caindo.
- **Ambiências por cena:** praia (ondas), estádio (torcida), cidade à noite e sala silenciosa (`amb_*`, em loop, com fade de 10 quadros).
- **Trilha:** a API de música da ElevenLabs não está liberada no plano gratuito. A trilha foi sintetizada localmente (`tools/make_music.py`): violão dedilhado, pad, baixo e chocalho, com acordes de 2 s. Ela sobe e desce com a história: cai nas lesões, sobe no ouro e nos recordes, fica quase só piano na eliminação. Toca a 0,2 sob a voz e 0,34 depois que a voz acaba.

## Fatos e como cada um é encenado

| Trecho | Fato | Fonte | Como aparece na tela (sem cartelas) |
|---|---|---|---|
| "onze anos… areia de São Vicente" | Nasceu em Mogi das Cruzes em fev/1992 e cresceu em São Vicente. Jogava futebol de praia e futsal. Entrou na base do Santos em 2003, aos 11 anos. | [Britannica](https://www.britannica.com/print/article/1940370), [Tupi](https://www.tupi.fm/?p=2436829), [Bleacher Report](https://bleacherreport.com/articles/1613006-the-evolution-of-neymar-how-brazils-superstar-in-the-making-rose-to-prominence) | O menino faz embaixadinha na areia ao pôr do sol, com dois chinelos como trave. |
| "O Santos abre a porta" | Base do Santos aos 11 anos. | idem | Um portão alvinegro (listras, sem escudo) se abre para as luzes do clube. |
| "Aos dezessete… Pacaembu" | Estreia profissional em 7/3/2009, aos 17 anos, no Pacaembu (Santos 2 × 1 Oeste). | [Lance!](https://www.lance.com.br/santos/relembre-como-foi-a-estreia-de-neymar-pelo-santos.html) | Ele entra correndo no gramado e a torcida alvinegra dispara flashes. |
| "levanta a Libertadores… desde Pelé" | Campeão da Libertadores de 2011 e melhor jogador do torneio. Foi a primeira do Santos desde a era Pelé (1962–63). | [Wikipedia](https://en.wikipedia.org/wiki/Neymar), [Goal](https://www.goal.com/br/listas/gols-titulos-recordes-neymar-santos/blt183e201ee0a708a2) | Ergue uma taça de prata genérica. Atrás dele, a lembrança em sépia de um campeão antigo erguendo a mesma taça. |
| "Aí vem o Barcelona" | Transferência para o Barcelona em 2013. | Wikipedia | Um avião cruza o oceano à noite rumo às luzes de outra costa. |
| "Em Berlim… último gol da final da Champions" | Final de 6/6/2015 em Berlim: Barcelona 3 × 1 Juventus. Neymar fez o terceiro gol, nos acréscimos. | [UEFA](https://www.uefa.com/uefachampionsleague/match/2015227--juventus-vs-barcelona/postmatch/report/), [SI](https://www.si.com/soccer/2015/06/06/champions-league-final-barcelona-juventus-neymar-goal) | De camisa listrada azul e grená, ele chuta, a rede estufa e cai confete. |
| "um joelho nas suas costas. Vértebra fraturada" | Quartas da Copa de 2014 contra a Colômbia: joelhada de Zúñiga, fratura da terceira vértebra lombar. | [FC Barcelona](https://www.fcbarcelona.com/en/news/1122582/injured-neymar-out-of-the-world-cup), [Al Jazeera](https://www.aljazeera.com/amp/sports/2014/7/5/injured-neymar-ruled-out-of-world-cup) | Na disputa pelo alto, o joelho de um adversário acerta as costas dele, seguido de dois quadros pretos e um tremor de câmera. Um raio-X mostra a vértebra rachando. |
| "fora do sete a um" | Ficou fora da semifinal (Brasil 1 × 7 Alemanha). | idem | Ele está deitado no sofá com colete. A TV, única luz da sala, mostra o placar "1 × 7" (texto num objeto, entra na palavra). |
| "no Maracanã, o último pênalti é seu… Ouro" | Final olímpica de 20/8/2016 no Maracanã: 1 × 1 e 5 × 4 nos pênaltis. Neymar bateu o pênalti decisivo e o Brasil ganhou seu primeiro ouro olímpico no futebol masculino. | [FIFA](https://inside.fifa.com/news/neymar-s-golden-penalty-sees-brazil-to-victory-2823069), [NPR](https://www.npr.org/sections/thetorch/2016/08/20/490781237/brazil-beats-germany-on-penalty-kicks-for-first-olympic-gold-medal) | Cobrança, goleiro para o lado errado, rede. Em close, a medalha de ouro cai no peito dele. |
| "Paris paga 222 milhões… mais cara da história" | PSG, 3/8/2017: €222 milhões (multa rescisória), recorde mundial, mais que o dobro do anterior (Pogba, €105 mi). | [SI](https://www.si.com/soccer/2017/08/03/psg-officially-announce-signing-barcelona-superstar-neymar-world-record-deal), [Guinness](https://www.guinnessworldrecords.com/news/2017/08/confirmed-neymar-becomes-most-expensive-footballer-in-transfer-history-484811), [theScore](https://www.thescore.com/uefa/news/1337370-paris-saint-germain-shatters-world-record-fee-with-222m-neymar-nab) | Maços de euro chovem numa pilha ao lado dele em Paris. Depois, duas pilhas em escala real: a dele (21 maços) e a do recorde anterior (10 maços, apagada). 222 ÷ 105 ≈ 2,1. |
| "passa Pelé em gols oficiais pela Seleção" | 8/9/2023, contra a Bolívia: 79 gols, mais que os 77 de Pelé na contagem da FIFA (jogos oficiais). A CBF conta 95 para Pelé, por isso o texto diz "gols oficiais". | [ESPN](https://espndeportes.espn.com/futbol/mundial/nota/_/id/11346724/neymar-supera-pele-maximo-goleador-historico-de-brasil), [Lance!](https://www.lance.com.br/selecao-brasileira/por-que-a-cbf-considera-pele-e-nao-neymar-como-maior-arthileiro-da-selecao-brasileira.html) | Dois tubos de bolas: o da lembrança em sépia com 77 e o dele subindo até 79, passando a linha. |
| "Semanas depois, o joelho rompe" | Ruptura do ligamento do joelho esquerdo em outubro de 2023, pela Seleção. | [Al Jazeera](https://www.aljazeera.com/amp/sports/2026/5/18/brazil-call-up-neymar-to-world-cup-2026-squad), [TNT Sports](https://www.tntsports.co.uk/football/neymar-targets-brazil-world-cup-glory-re-joining-boyhood-club-santos-al-hilal-one-more-thing-win_sto20077051/story.shtml) | Ele corre, o joelho cede e ele cai segurando a perna. |
| "Você volta pra casa. Pro Santos." | Deixou o Al-Hilal e voltou ao Santos em janeiro de 2025. | [Folha PE](https://www.folhape.com.br/esportes/neymar-santos/388189/), [News4JAX](https://www.news4jax.com/sports/2025/01/28/saudi-arabia-club-al-hilal-says-contract-with-neymar-has-been-terminated-by-mutual-consent/) | O mesmo portão alvinegro se abre de novo, agora para o Neymar adulto. |
| "sua quarta Copa" | Convocado por Ancelotti em 18/5/2026 para a quarta Copa (2014, 2018, 2022, 2026). | [Al Jazeera](https://www.aljazeera.com/amp/sports/2026/5/18/brazil-call-up-neymar-to-world-cup-2026-squad), [Agência Brasil](https://agenciabrasil.ebc.com.br/esportes/noticia/2026-05/brasil-contara-na-copa-com-o-maior-artilheiro-da-sua-historia-neymar) | No vestiário, quatro nichos acendem um a um. Ele entra sob a quarta luz, no nicho vazio. |
| "Um pênalti, o gol oitenta… e a eliminação" | 5/7/2026, oitavas, Brasil 1 × 2 Noruega: o gol brasileiro foi de pênalti do Neymar, o 80º dele pela Seleção. | [Band](https://www.band.com.br/esportes/futebol/copa-do-mundo/noticias/na-ultima-danca-pela-selecao-em-copa-neymar-faz-gol-cria-confusao-e-chora-202607051926), [Gazeta Esportiva](https://www.gazetaesportiva.com/?p=3817174), [A Gazeta](https://www.agazeta.com.br/mundo/despedida-de-neymar-da-selecao-aos-34-anos-penalti-confusao-com-goleiro-e-cartao-amarelo-em-33-minutos-jogados-0726) | Cobrança e rede, e o telão mostra "80" (texto num objeto). Depois, os adversários comemoram e ele cai de joelhos. |
| "Tentei… agora acabou." | Frase dele após o jogo: "Tentei, tentei. Agora, acabou." | [Band](https://www.band.com.br/esportes/futebol/copa-do-mundo/noticias/neymar-abre-o-jogo-apos-eliminacao-do-brasil-para-noruega-acabou-202607052016), [Flashscore](https://www.flashscore.com.br/noticias/tentei-agora-acabou-neymar-anuncia-fim-de-ciclo-na-selecao-brasileira/Iuq27iSs/) | Close dele chorando. |

**Liberdades dramáticas:** cenário e tempo, como o pôr do sol, a noite, a sala com TV e o vestiário, são encenação. Nenhum fato da narração depende deles. O adversário de 2014 e os de 2026 não têm cores nem escudos reais. Não há logos de clubes, de patrocinadores ou de competições. As camisas usam só as cores (Santos branca, Barça listrada azul e grená, Seleção amarela, PSG azul-marinho). O campeão em sépia é uma silhueta genérica, sem os traços de nenhuma pessoa.

## Quadros-chave (composição: quadro = 15 + segundos × 30, depois das pausas)

| Palavra | Quadro | Palavra | Quadro | Palavra | Quadro |
|---|---|---|---|---|---|
| bola | 73 | Neymar | 161 | Santos | 218 |
| abre | 232 | estreia | 313 | Pacaembu | 326 |
| levanta | 400 | desde / Pelé | 480 / 491 | Barcelona | 534 |
| faz / gol | 593 / 620 | Champions | 643 | joelho | 751 |
| costas | 777 | fraturada | 821 | sete a um | 884–893 |
| Maracanã | 963 | pênalti | 1006 | Ouro | 1058 |
| Paris | 1100 | transferência | 1202 | mais cara | 1223–1233 |
| passa Pelé | 1328–1335 | Seleção | 1381 | rompe | 1457 |
| casa | 1513 | Santos | 1541 | quarta | 1632 |
| pênalti | 1675 | oitenta | 1706 | eliminação | 1751 |
| Tentei | 1804 | acabou | 1841 | Neymar? | 1964 (a voz termina em 1985) |

A tabela completa está em `input/cues.txt`.

## Planos (23)

A1 praia (0–130) · A2 close do menino (130–210) · A3 portão (210–266) · A4 Pacaembu (266–356) · A5 taça (356–440) · A6 lembrança em sépia (440–514) · A7 avião (514–562) · A8 Berlim (562–686) · A9 joelhada (686–804) · A10 raio-X (804–852) · A11 sofá e TV (852–921) · A12 pênalti no Maracanã (921–1054) · A13 medalha (1054–1097) · A14 Paris (1097–1195) · A15 pilhas de dinheiro (1195–1272) · A16 tubos de bolas (1272–1407) · A17 joelho (1407–1491) · A18 volta pelo portão (1491–1577) · A19 vestiário (1577–1666) · A20a pênalti e 80 (1666–1745) · A20b eliminação (1745–1800) · A21 choro (1800–1885) · A22a praia com o menino (1885–1985) · A22b close final (1985–2095).

## Licenças

- **ElevenLabs:** o plano gratuito **não dá licença comercial**. Para monetizar no YouTube, a narração e os efeitos precisam ser gerados de novo num plano pago (Starter ou acima).
- **Remotion:** gratuito para pessoas físicas e empresas de até 3 pessoas.
- **Imagem de pessoa real:** o filme é uma biografia factual em desenho genérico, sem logos nem a voz dele. Mesmo assim, para uso comercial, vale conferir as regras de direito de imagem da plataforma onde for publicado.
