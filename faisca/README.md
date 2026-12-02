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
| Gerador de dados | `treino/gerar_dataset.py` | Transforma as tabelas em cerca de 21 mil conversas, com variações de escrita |
| Treino | `treino/treinar.py` | Pré-treino em texto geral, depois ajuste fino para conversa |
| Exportação | `treino/exportar.py` | Pesos em int8 com escala por linha (cerca de 30 MB) |
| Motor no celular | `android/.../Modelo.java` | Inferência em Java puro, com cache KV e várias threads |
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

## Limitações

É um modelo pequeno (cerca de 30 milhões de parâmetros; modelos grandes têm
bilhões), treinado só em CPU. Ele conversa bem sobre os assuntos que viu no
treino. Fora deles, ainda responde em português fluente, mas pode inventar
informações. Confira qualquer informação importante.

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
