"""Matemática: conceitos e geradores de contas."""
import random

MATEMATICA = [
    ("matemática", "f", "Matemática é a ciência que estuda números, quantidades, formas, padrões e relações lógicas. Ela é usada em tudo, da conta do supermercado à construção de prédios e à programação de computadores."),
    ("número primo", "m", "Número primo é um número natural maior que 1 que só pode ser dividido por 1 e por ele mesmo. Exemplos: 2, 3, 5, 7, 11, 13, 17, 19, 23 e 29. O 2 é o único primo par."),
    ("número par", "m", "Número par é aquele que pode ser dividido por 2 sem sobrar resto, como 0, 2, 4, 6 e 8. Ele sempre termina em 0, 2, 4, 6 ou 8."),
    ("número ímpar", "m", "Número ímpar é aquele que, dividido por 2, deixa resto 1, como 1, 3, 5, 7 e 9. Ele sempre termina em 1, 3, 5, 7 ou 9."),
    ("fração", "f", "Fração é uma forma de representar partes de um todo. Em 3/4, por exemplo, o todo foi dividido em 4 partes iguais (denominador) e estamos pegando 3 delas (numerador)."),
    ("porcentagem", "f", "Porcentagem é uma forma de expressar uma parte de 100. Por exemplo, 25% significa 25 de cada 100, ou um quarto. Para calcular 10% de um valor, basta dividir por 10."),
    ("equação", "f", "Equação é uma igualdade matemática com um valor desconhecido, geralmente chamado de x. Resolver a equação é descobrir quanto vale x. Por exemplo, em x + 3 = 5, x vale 2."),
    ("número pi", "m", "O pi (π) é a razão entre o comprimento de uma circunferência e o seu diâmetro. Ele vale aproximadamente 3,14159 e tem infinitas casas decimais que não se repetem."),
    ("teorema de Pitágoras", "m", "O teorema de Pitágoras diz que, em um triângulo retângulo, o quadrado da hipotenusa (o lado maior) é igual à soma dos quadrados dos catetos: a² = b² + c². Por exemplo, em um triângulo de lados 3 e 4, a hipotenusa mede 5."),
    ("triângulo", "m", "Triângulo é uma figura geométrica com três lados e três ângulos. A soma dos ângulos internos de qualquer triângulo é sempre 180 graus."),
    ("quadrado", "m", "Quadrado é uma figura geométrica com quatro lados iguais e quatro ângulos retos, de 90 graus. Sua área é o lado vezes o lado."),
    ("retângulo", "m", "Retângulo é uma figura com quatro lados e quatro ângulos retos, com lados opostos iguais. Sua área é a base vezes a altura."),
    ("círculo", "m", "Círculo é a região plana limitada por uma circunferência, em que todos os pontos da borda ficam à mesma distância do centro. Sua área é pi vezes o raio ao quadrado."),
    ("ângulo reto", "m", "Ângulo reto é um ângulo de exatamente 90 graus, como o canto de uma folha de papel."),
    ("área", "f", "Área é a medida do tamanho de uma superfície. É medida em unidades quadradas, como metros quadrados (m²). A área de um retângulo é a base vezes a altura."),
    ("perímetro", "m", "Perímetro é a soma das medidas de todos os lados de uma figura, ou seja, o comprimento do seu contorno."),
    ("média", "f", "Média aritmética é a soma de todos os valores dividida pela quantidade de valores. Por exemplo, a média de 4, 6 e 8 é (4 + 6 + 8) / 3 = 6."),
    ("raiz quadrada", "f", "A raiz quadrada de um número é o valor que, multiplicado por ele mesmo, dá esse número. Por exemplo, a raiz quadrada de 25 é 5, porque 5 vezes 5 é 25."),
    ("potência", "f", "Potência é uma multiplicação de um número por ele mesmo várias vezes. Por exemplo, 2 elevado a 3 (2³) é 2 × 2 × 2 = 8."),
    ("número negativo", "m", "Números negativos são números menores que zero, como -1, -5 e -10. Eles são usados, por exemplo, para indicar temperaturas abaixo de zero ou dívidas."),
    ("estatística", "f", "Estatística é a área da matemática que coleta, organiza e analisa dados para tirar conclusões, como em pesquisas eleitorais e estudos de saúde."),
    ("probabilidade", "f", "Probabilidade é a chance de algo acontecer, de 0 (impossível) a 1 (certo), ou de 0% a 100%. Ao jogar uma moeda, a probabilidade de dar cara é de 50%."),
    ("regra de três", "f", "Regra de três é um método para encontrar um valor desconhecido quando há proporção entre grandezas. Exemplo: se 2 kg custam 10 reais, 5 kg custam x. Multiplicando cruzado: 2x = 50, então x = 25 reais."),
    ("zero", "m", "O zero é o número que representa a ausência de quantidade. Ele foi desenvolvido na Índia antiga e é fundamental para o nosso sistema de numeração. Qualquer número multiplicado por zero dá zero, e não é possível dividir por zero."),
    ("infinito", "m", "Infinito é a ideia de algo que não tem fim. Na matemática, os números naturais são infinitos: sempre dá para somar mais um. O símbolo do infinito é ∞."),
]

FAQ_MAT = [
    (["Quanto é 1 + 1?", "Quanto é um mais um?"], "1 + 1 = 2."),
    (["Quanto é 2 + 2?", "Quanto é dois mais dois?"], "2 + 2 = 4."),
    (["Quanto é 10 dividido por 0?", "Pode dividir por zero?", "Quanto é um número dividido por zero?"], "Não é possível dividir por zero: a operação não tem resultado definido na matemática."),
    (["Qual o valor de pi?", "Quanto vale pi?"], "O pi vale aproximadamente 3,14159. Muitas vezes usamos só 3,14."),
    (["Quais são os números primos até 50?", "Números primos até 50"], "Os números primos até 50 são: 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43 e 47."),
    (["Como calcular porcentagem?", "Como fazer conta de porcentagem?"], "Para calcular uma porcentagem de um valor, multiplique o valor pela porcentagem e divida por 100. Exemplo: 20% de 150 é 150 × 20 / 100 = 30."),
    (["Como calcular a média?", "Como fazer média?"], "Some todos os valores e divida pela quantidade de valores. Exemplo: as notas 7, 8 e 9 somam 24; dividindo por 3, a média é 8."),
    (["Como calcular a área de um círculo?", "Fórmula da área do círculo"], "A área do círculo é pi vezes o raio ao quadrado: A = π × r². Por exemplo, um círculo de raio 2 tem área de aproximadamente 3,14 × 4 = 12,56."),
    (["Como calcular a área de um triângulo?", "Fórmula da área do triângulo"], "A área do triângulo é a base vezes a altura dividido por 2: A = (b × h) / 2."),
    (["O que é a tabuada?", "Me fala a tabuada"], "A tabuada é a tabela das multiplicações de 1 a 10. Por exemplo, a tabuada do 2 é: 2, 4, 6, 8, 10, 12, 14, 16, 18 e 20. Me pergunte a tabuada de qualquer número!"),
    (["Quanto é um milhão?", "Quantos zeros tem um milhão?"], "Um milhão é 1.000.000: o número 1 seguido de seis zeros. Mil milhões formam um bilhão, que tem nove zeros."),
    (["Quantos zeros tem um bilhão?"], "Um bilhão é 1.000.000.000: o número 1 seguido de nove zeros."),
]

NUM_EXTENSO = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
               "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove", "vinte"]


def fmt(n):
    """Formata número no padrão brasileiro (1.234,5)."""
    if isinstance(n, float):
        if abs(n - round(n)) < 1e-9:
            n = int(round(n))
        else:
            s = f"{n:.2f}".rstrip("0").rstrip(".")
            inteiro, _, dec = s.partition(".")
            return fmt(int(inteiro)) + ("," + dec if dec else "")
    s = f"{abs(n):,}".replace(",", ".")
    return ("-" if n < 0 else "") + s


def gerar_contas(rng: random.Random, n: int):
    """Gera n pares (pergunta, resposta) de aritmética."""
    out = []
    for _ in range(n):
        tipo = rng.choice(["soma", "soma", "sub", "mult", "mult", "div", "pct", "quad", "tab_item", "dobro", "metade"])
        if tipo == "soma":
            a, b = rng.randint(0, rng.choice([10, 20, 100, 1000])), rng.randint(0, rng.choice([10, 20, 100, 1000]))
            q = rng.choice([f"Quanto é {a} + {b}?", f"quanto é {a}+{b}", f"{a} + {b}", f"Quanto dá {a} mais {b}?", f"Soma {a} com {b}", f"Qual o resultado de {a} + {b}?", f"{a}+{b}=?", f"Calcule {a} + {b}"])
            r = rng.choice([f"{a} + {b} = {fmt(a + b)}.", f"O resultado é {fmt(a + b)}.", f"{a} mais {b} é igual a {fmt(a + b)}."])
        elif tipo == "sub":
            a, b = rng.randint(0, rng.choice([20, 100, 1000])), rng.randint(0, rng.choice([20, 100]))
            q = rng.choice([f"Quanto é {a} - {b}?", f"quanto é {a}-{b}", f"{a} - {b}", f"Quanto dá {a} menos {b}?", f"Qual o resultado de {a} - {b}?", f"{a}-{b}=?", f"Calcule {a} - {b}"])
            r = rng.choice([f"{a} - {b} = {fmt(a - b)}.", f"O resultado é {fmt(a - b)}.", f"{a} menos {b} é igual a {fmt(a - b)}."])
        elif tipo == "mult":
            a, b = rng.randint(0, rng.choice([10, 12, 20, 100])), rng.randint(0, rng.choice([10, 12, 20]))
            op = rng.choice(["x", "*", "×", "vezes"])
            q = rng.choice([f"Quanto é {a} {op} {b}?", f"quanto é {a}{op}{b}", f"{a} {op} {b}", f"Quanto dá {a} vezes {b}?", f"Qual o resultado de {a} {op} {b}?", f"Multiplica {a} por {b}", f"Calcule {a} {op} {b}"])
            r = rng.choice([f"{a} × {b} = {fmt(a * b)}.", f"O resultado é {fmt(a * b)}.", f"{a} vezes {b} é igual a {fmt(a * b)}."])
        elif tipo == "div":
            b = rng.randint(1, 12)
            c = rng.randint(0, 20)
            a = b * c
            if rng.random() < 0.2:
                a += rng.randint(1, b - 1) if b > 1 else 0
            op = rng.choice(["/", ":", "÷", "dividido por"])
            q = rng.choice([f"Quanto é {a} {op} {b}?", f"quanto é {a}{op}{b}", f"{a} {op} {b}", f"Quanto dá {a} dividido por {b}?", f"Divide {a} por {b}", f"Calcule {a} {op} {b}"])
            res = a / b
            if a % b == 0:
                r = rng.choice([f"{a} ÷ {b} = {fmt(a // b)}.", f"O resultado é {fmt(a // b)}.", f"{a} dividido por {b} é igual a {fmt(a // b)}."])
            else:
                r = f"{a} ÷ {b} = {fmt(round(res, 2))} (aproximadamente). Na divisão inteira, dá {a // b} e sobra resto {a % b}."
        elif tipo == "pct":
            p = rng.choice([5, 10, 15, 20, 25, 30, 40, 50, 75, 100])
            v = rng.choice([10, 20, 40, 50, 80, 100, 120, 150, 200, 250, 300, 400, 500, 800, 1000, 2000])
            res = v * p / 100
            q = rng.choice([f"Quanto é {p}% de {v}?", f"quanto é {p} por cento de {v}", f"{p}% de {v}", f"Calcule {p}% de {v}"])
            r = f"{p}% de {fmt(v)} é {fmt(res)}, porque {fmt(v)} × {p} / 100 = {fmt(res)}."
        elif tipo == "quad":
            a = rng.randint(1, 20)
            if rng.random() < 0.5:
                q = rng.choice([f"Quanto é {a} ao quadrado?", f"{a}²", f"Quanto é {a} elevado a 2?"])
                r = f"{a} ao quadrado é {a * a}, porque {a} × {a} = {a * a}."
            else:
                q = rng.choice([f"Qual a raiz quadrada de {a * a}?", f"Raiz quadrada de {a * a}", f"√{a * a}"])
                r = f"A raiz quadrada de {a * a} é {a}, porque {a} × {a} = {a * a}."
        elif tipo == "tab_item":
            a = rng.randint(1, 10)
            q = rng.choice([f"Tabuada do {a}", f"Me fala a tabuada do {a}", f"Qual é a tabuada do {a}?", f"tabuada de {a}"])
            linhas = "\n".join(f"{a} × {i} = {a * i}" for i in range(1, 11))
            r = f"Tabuada do {a}:\n{linhas}"
        elif tipo == "dobro":
            a = rng.randint(1, 500)
            q = rng.choice([f"Qual o dobro de {a}?", f"dobro de {a}", f"Quanto é o dobro de {a}?"])
            r = f"O dobro de {a} é {fmt(2 * a)}."
        else:
            a = rng.randint(1, 500) * 2
            q = rng.choice([f"Qual a metade de {a}?", f"metade de {a}", f"Quanto é a metade de {a}?"])
            r = f"A metade de {a} é {fmt(a // 2)}."
        out.append((q, r))
    return out


def gerar_contas_extenso(rng: random.Random, n: int):
    out = []
    for _ in range(n):
        a, b = rng.randint(0, 10), rng.randint(0, 10)
        if rng.random() < 0.5:
            q = f"Quanto é {NUM_EXTENSO[a]} mais {NUM_EXTENSO[b]}?"
            r = f"{NUM_EXTENSO[a].capitalize()} mais {NUM_EXTENSO[b]} é igual a {NUM_EXTENSO[a + b]} ({a} + {b} = {a + b})."
        else:
            q = f"Quanto é {NUM_EXTENSO[a]} vezes {NUM_EXTENSO[b]}?"
            v = a * b
            ext = NUM_EXTENSO[v] if v <= 20 else str(v)
            r = f"{NUM_EXTENSO[a].capitalize()} vezes {NUM_EXTENSO[b]} é igual a {ext} ({a} × {b} = {v})."
        out.append((q, r))
    return out


def gerar_par_impar_primo(rng: random.Random, n: int):
    def primo(x):
        if x < 2:
            return False
        i = 2
        while i * i <= x:
            if x % i == 0:
                return False
            i += 1
        return True
    out = []
    for _ in range(n):
        a = rng.randint(0, 200)
        t = rng.random()
        if t < 0.5:
            q = rng.choice([f"{a} é par ou ímpar?", f"O número {a} é par?", f"{a} é ímpar?"])
            r = f"{a} é {'par' if a % 2 == 0 else 'ímpar'}" + (", porque é divisível por 2." if a % 2 == 0 else ", porque dividido por 2 deixa resto 1.")
        else:
            q = rng.choice([f"{a} é primo?", f"O número {a} é primo?", f"{a} é um número primo?"])
            if primo(a):
                r = f"Sim, {a} é primo: só é divisível por 1 e por ele mesmo."
            elif a < 2:
                r = f"Não, {a} não é primo. Os números primos começam a partir do 2."
            else:
                d = next(i for i in range(2, a) if a % i == 0)
                r = f"Não, {a} não é primo, porque é divisível por {d} ({a} = {d} × {a // d})."
        out.append((q, r))
    return out
