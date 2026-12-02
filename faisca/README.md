# Faísca: IA local feita do zero para Android

Faísca é um modelo de linguagem pequeno, criado e treinado do zero, que roda
offline dentro de um app Android. O alvo foi o Samsung Galaxy A35 5G, mas o app
funciona em qualquer Android 8.0 ou mais novo.

Nenhum modelo pronto foi usado. Tudo foi feito para este projeto:

| Parte | Arquivo | O que é |
|---|---|---|
| Tokenizador | `treino/tokenizador.py`, `Tokenizador.java` | BPE em nível de bytes, vocabulário de 8192 |
| Arquitetura | `treino/modelo.py` | Transformer decodificador (RMSNorm, RoPE, SwiGLU), cerca de 29,5 M de parâmetros |
| Dados de conversa | `treino/dados/*.py` | Perguntas e respostas em português escritas para o projeto |
| Gerador de dados | `treino/gerar_dataset.py` | Transforma as tabelas em cerca de 24 mil conversas, com variações de escrita |
| Treino | `treino/treinar.py` | Pré-treino em texto geral, depois ajuste fino para conversa |
| Exportação | `treino/exportar.py` | Pesos em int8 com escala por linha (cerca de 30 MB) |
| Motor no celular | `android/.../Modelo.java` | Inferência em Java puro, com cache KV e várias threads |
| Calculadora | `android/.../Calculadora.java` | Contas exatas quando a mensagem é só uma conta ("quanto é 125 + 37?") |
| App | `android/.../MainActivity.java` | Interface de chat |

O APK pronto fica em `apk/Faisca-IA.apk`.

## Instalar no celular

1. Copie `apk/Faisca-IA.apk` para o celular.
2. Abra o arquivo e permita "instalar apps desconhecidos" para o app que você
   usou para abrir o APK (Arquivos, Chrome etc.).
3. Abra o app **Faísca IA**. O modelo carrega em poucos segundos e funciona sem
   internet.

O APK é assinado com uma chave de desenvolvimento. Se você recompilar em outra
máquina, desinstale a versão anterior antes de instalar a nova.

## Dados de treino

- **Português geral** (pré-treino, cerca de 21 MB de texto): obras de Machado de
  Assis (domínio público), notícias do corpus Mac-Morpho (Folha de S.Paulo, 1994)
  e frases do corpus Floresta. Os três vêm dos pacotes de dados abertos do NLTK.
- **Conversa** (ajuste fino): perguntas e respostas escritas para este projeto,
  sobre conversa do dia a dia, ciência, saúde, tecnologia, geografia (países,
  capitais, estados), história, pessoas famosas, economia, língua portuguesa,
  culinária, animais, folclore e matemática. Os exemplos de contas são gerados por
  programa.

## O que foi testado

- O motor Java do app foi comparado com o PyTorch nos mesmos pesos: a
  diferença máxima nos logits foi de 0,000003.
- A quantização int8 mantém o mesmo token mais provável em cerca de 98% dos
  casos, e as respostas de teste saíram idênticas às do modelo original.
- O APK foi instalado e usado num emulador Android 9 (x86_64): abre, carrega
  o modelo, responde perguntas digitadas e sugeridas, usa a calculadora e abre
  os menus, sem nenhum erro.
- No PC, o motor Java gera cerca de 40 a 60 tokens por segundo com 4 threads.
  O app não foi testado num Galaxy A35 de verdade. Pelo processador do aparelho
  (Exynos 1380), a expectativa é de algumas dezenas de tokens por segundo,
  o bastante para ver a resposta aparecer em tempo real.

## Limitações

É um modelo pequeno (cerca de 30 milhões de parâmetros; modelos grandes têm
bilhões), treinado só em CPU. Ele conversa bem sobre os assuntos que viu no
treino, e também entende perguntas escritas de outros jeitos ("o q vc sabe
sobre o sol", "pq o mar eh salgado"). Fora desses assuntos, ele foi treinado
para avisar que não sabe em vez de inventar, mas ainda pode errar ou confundir
temas parecidos. Confira qualquer informação importante.

Contas com números grandes são o ponto fraco de modelos pequenos. Por isso o
app tem uma calculadora exata: quando a mensagem é só uma conta, o resultado
vem da calculadora (aparece "calculadora exata" embaixo da resposta). Todo o
resto vem do modelo.

## Refazer tudo

```bash
cd treino
pip install torch numpy
# 1) corpora do NLTK (machado, mac_morpho, floresta) em <corpora>/
python preparar_corpus.py <corpora> corpus_geral.txt
python gerar_dataset.py dados
python treinar_tokenizador.py corpus_geral.txt dados dados/tokenizador.bin
python treinar.py --fase pre --dados dados --corpus corpus_geral.txt --passos 1200 --lr 1.5e-3 --lr_min 3e-4 --saida pre.pt --compilar
python treinar.py --fase sft --dados dados --corpus corpus_geral.txt --passos 1800 --lr 1e-3 --lr_min 2e-5 --retomar pre.pt --saida final.pt --compilar
# (no modelo publicado, esta rodada foi interrompida no passo 1250 e seguida de mais duas
#  rodadas curtas com os dados ampliados:
#  1000 passos com lr 6e-4 e 600 passos com lr 3e-4, cada uma retomando da anterior)
python exportar.py final.pt ../android/app/src/main/assets/modelo.bin
cp dados/tokenizador.bin ../android/app/src/main/assets/

cd ../android
./gradlew assembleRelease   # precisa do Android SDK (platform 35, build-tools 35)
```

Para testar no PC o mesmo motor Java do celular:

```bash
javac -d /tmp/fj android/app/src/main/java/br/faisca/ia/{Tokenizador,Modelo,Conversa}.java ferramentas/TesteDesktop.java
java -cp /tmp/fj TesteDesktop android/app/src/main/assets/modelo.bin android/app/src/main/assets/tokenizador.bin
```
