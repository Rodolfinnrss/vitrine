package app.xadrezvisao.chess

/**
 * Regras do xadrez suficientes para: validar a posição lida da tela, gerar a FEN,
 * e converter os lances do Stockfish (UCI, ex. "g1f3") para notação em português ("Cf3").
 * Casas: 0 = a1, 7 = h1, 56 = a8, 63 = h8. Peças: "PNBRQK" brancas, minúsculas pretas, '.' vazia.
 */
data class Move(val from: Int, val to: Int, val promo: Char = ' ') {
    fun uci(): String = sqName(from) + sqName(to) + (if (promo != ' ') promo.lowercaseChar().toString() else "")
}

fun sqName(sq: Int) = "${'a' + sq % 8}${sq / 8 + 1}"
fun fileOf(sq: Int) = sq % 8
fun rankOf(sq: Int) = sq / 8

class Position(
    val board: CharArray,
    val whiteToMove: Boolean,
    val castling: String = "-",
    val epSquare: Int = -1,
) {
    init {
        require(board.size == 64)
    }

    operator fun get(sq: Int) = board[sq]

    private fun isWhite(p: Char) = p in "PNBRQK"
    private fun isBlack(p: Char) = p in "pnbrqk"
    private fun isOwn(p: Char, white: Boolean) = if (white) isWhite(p) else isBlack(p)
    private fun isEnemy(p: Char, white: Boolean) = if (white) isBlack(p) else isWhite(p)

    fun toFen(): String {
        val sb = StringBuilder()
        for (r in 7 downTo 0) {
            var empty = 0
            for (f in 0 until 8) {
                val p = board[r * 8 + f]
                if (p == '.') empty++ else {
                    if (empty > 0) sb.append(empty)
                    empty = 0
                    sb.append(p)
                }
            }
            if (empty > 0) sb.append(empty)
            if (r > 0) sb.append('/')
        }
        sb.append(if (whiteToMove) " w " else " b ")
        sb.append(castling.ifEmpty { "-" })
        sb.append(' ').append(if (epSquare >= 0) sqName(epSquare) else "-")
        sb.append(" 0 1")
        return sb.toString()
    }

    fun kingSquare(white: Boolean): Int = board.indexOf(if (white) 'K' else 'k')

    /** A casa [sq] é atacada por peças da cor [byWhite]? */
    fun isAttacked(sq: Int, byWhite: Boolean): Boolean {
        val f = fileOf(sq)
        val r = rankOf(sq)
        // peões
        val pr = if (byWhite) r - 1 else r + 1
        val pawn = if (byWhite) 'P' else 'p'
        if (pr in 0..7) {
            if (f > 0 && board[pr * 8 + f - 1] == pawn) return true
            if (f < 7 && board[pr * 8 + f + 1] == pawn) return true
        }
        val knight = if (byWhite) 'N' else 'n'
        for ((df, dr) in KNIGHT) at(f + df, r + dr)?.let { if (board[it] == knight) return true }
        val king = if (byWhite) 'K' else 'k'
        for ((df, dr) in KING) at(f + df, r + dr)?.let { if (board[it] == king) return true }
        val rook = if (byWhite) 'R' else 'r'
        val bishop = if (byWhite) 'B' else 'b'
        val queen = if (byWhite) 'Q' else 'q'
        for ((df, dr) in ROOK_DIRS) {
            val hit = firstPiece(f, r, df, dr)
            if (hit != '.' && (hit == rook || hit == queen)) return true
        }
        for ((df, dr) in BISHOP_DIRS) {
            val hit = firstPiece(f, r, df, dr)
            if (hit != '.' && (hit == bishop || hit == queen)) return true
        }
        return false
    }

    private fun firstPiece(f0: Int, r0: Int, df: Int, dr: Int): Char {
        var f = f0 + df
        var r = r0 + dr
        while (f in 0..7 && r in 0..7) {
            val p = board[r * 8 + f]
            if (p != '.') return p
            f += df
            r += dr
        }
        return '.'
    }

    fun inCheck(white: Boolean): Boolean {
        val k = kingSquare(white)
        return k >= 0 && isAttacked(k, !white)
    }

    /** Retorna uma mensagem de erro se a posição for impossível, ou null se for válida. */
    fun validate(): String? {
        val wk = board.count { it == 'K' }
        val bk = board.count { it == 'k' }
        if (wk != 1) return if (wk == 0) "Rei branco não encontrado." else "Mais de um rei branco."
        if (bk != 1) return if (bk == 0) "Rei preto não encontrado." else "Mais de um rei preto."
        for (f in 0 until 8) {
            if (board[f] in "Pp" || board[56 + f] in "Pp") return "Peão na primeira ou última fileira."
        }
        if (board.count { isWhite(it) } > 16 || board.count { isBlack(it) } > 16) return "Peças demais no tabuleiro."
        if (board.count { it == 'P' } > 8 || board.count { it == 'p' } > 8) return "Peões demais no tabuleiro."
        if (inCheck(!whiteToMove)) {
            return if (whiteToMove) "As pretas estão em xeque, então não pode ser a vez das brancas."
            else "As brancas estão em xeque, então não pode ser a vez das pretas."
        }
        return null
    }

    fun pseudoMoves(): List<Move> {
        val w = whiteToMove
        val out = ArrayList<Move>(48)
        for (sq in 0 until 64) {
            val p = board[sq]
            if (!isOwn(p, w)) continue
            val f = fileOf(sq)
            val r = rankOf(sq)
            when (p.uppercaseChar()) {
                'P' -> {
                    val dir = if (w) 1 else -1
                    val startRank = if (w) 1 else 6
                    val lastRank = if (w) 7 else 0
                    val one = at(f, r + dir)
                    if (one != null && board[one] == '.') {
                        addPawn(out, sq, one, lastRank)
                        val two = at(f, r + 2 * dir)
                        if (r == startRank && two != null && board[two] == '.') out.add(Move(sq, two))
                    }
                    for (df in intArrayOf(-1, 1)) {
                        val t = at(f + df, r + dir) ?: continue
                        if (isEnemy(board[t], w) || t == epSquare) addPawn(out, sq, t, lastRank)
                    }
                }
                'N' -> for ((df, dr) in KNIGHT) at(f + df, r + dr)?.let { if (!isOwn(board[it], w)) out.add(Move(sq, it)) }
                'K' -> {
                    for ((df, dr) in KING) at(f + df, r + dr)?.let { if (!isOwn(board[it], w)) out.add(Move(sq, it)) }
                    addCastling(out, sq)
                }
                'B' -> slide(out, sq, BISHOP_DIRS)
                'R' -> slide(out, sq, ROOK_DIRS)
                'Q' -> {
                    slide(out, sq, BISHOP_DIRS)
                    slide(out, sq, ROOK_DIRS)
                }
            }
        }
        return out
    }

    private fun addPawn(out: MutableList<Move>, from: Int, to: Int, lastRank: Int) {
        if (rankOf(to) == lastRank) for (pr in "QRBN") out.add(Move(from, to, pr)) else out.add(Move(from, to))
    }

    private fun addCastling(out: MutableList<Move>, sq: Int) {
        val w = whiteToMove
        val home = if (w) 4 else 60
        if (sq != home || inCheck(w)) return
        val kSide = if (w) 'K' else 'k'
        val qSide = if (w) 'Q' else 'q'
        if (kSide in castling && board[home + 1] == '.' && board[home + 2] == '.' &&
            !isAttacked(home + 1, !w) && !isAttacked(home + 2, !w)
        ) out.add(Move(home, home + 2))
        if (qSide in castling && board[home - 1] == '.' && board[home - 2] == '.' && board[home - 3] == '.' &&
            !isAttacked(home - 1, !w) && !isAttacked(home - 2, !w)
        ) out.add(Move(home, home - 2))
    }

    private fun slide(out: MutableList<Move>, sq: Int, dirs: Array<IntArray>) {
        val w = whiteToMove
        for ((df, dr) in dirs) {
            var f = fileOf(sq) + df
            var r = rankOf(sq) + dr
            while (f in 0..7 && r in 0..7) {
                val t = r * 8 + f
                if (isOwn(board[t], w)) break
                out.add(Move(sq, t))
                if (board[t] != '.') break
                f += df
                r += dr
            }
        }
    }

    fun play(m: Move): Position {
        val b = board.copyOf()
        val p = b[m.from]
        val w = isWhite(p)
        b[m.to] = if (m.promo != ' ') (if (w) m.promo.uppercaseChar() else m.promo.lowercaseChar()) else p
        b[m.from] = '.'
        if (p.uppercaseChar() == 'P' && m.to == epSquare) b[m.to + (if (w) -8 else 8)] = '.'
        if (p.uppercaseChar() == 'K' && kotlin.math.abs(m.to - m.from) == 2) {
            if (m.to > m.from) {
                b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = '.'
            } else {
                b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = '.'
            }
        }
        var cr = castling
        fun drop(c: Char) { cr = cr.replace(c.toString(), "") }
        if (p == 'K') { drop('K'); drop('Q') }
        if (p == 'k') { drop('k'); drop('q') }
        for (s in intArrayOf(m.from, m.to)) when (s) {
            0 -> drop('Q'); 7 -> drop('K'); 56 -> drop('q'); 63 -> drop('k')
        }
        val ep = if (p.uppercaseChar() == 'P' && kotlin.math.abs(m.to - m.from) == 16) (m.from + m.to) / 2 else -1
        return Position(b, !whiteToMove, cr.ifEmpty { "-" }, ep)
    }

    fun legalMoves(): List<Move> = pseudoMoves().filter { !play(it).inCheck(whiteToMove) }

    fun parseUci(uci: String): Move? {
        if (uci.length < 4) return null
        val from = (uci[0] - 'a') + (uci[1] - '1') * 8
        val to = (uci[2] - 'a') + (uci[3] - '1') * 8
        val promo = if (uci.length >= 5) uci[4].uppercaseChar() else ' '
        return legalMoves().firstOrNull { it.from == from && it.to == to && it.promo == promo }
    }

    /** Notação algébrica em português: R=rei, D=dama, T=torre, B=bispo, C=cavalo. */
    fun san(m: Move): String {
        val p = board[m.from].uppercaseChar()
        val legal = legalMoves()
        val sb = StringBuilder()
        if (p == 'K' && kotlin.math.abs(m.to - m.from) == 2) {
            sb.append(if (m.to > m.from) "O-O" else "O-O-O")
        } else {
            val capture = board[m.to] != '.' || (p == 'P' && m.to == epSquare)
            if (p == 'P') {
                if (capture) sb.append('a' + fileOf(m.from)).append('x')
                sb.append(sqName(m.to))
                if (m.promo != ' ') sb.append('=').append(PT[m.promo.uppercaseChar()])
            } else {
                sb.append(PT[p])
                val rivals = legal.filter { it.to == m.to && it.from != m.from && board[it.from].uppercaseChar() == p }
                if (rivals.isNotEmpty()) {
                    val sameFile = rivals.any { fileOf(it.from) == fileOf(m.from) }
                    val sameRank = rivals.any { rankOf(it.from) == rankOf(m.from) }
                    when {
                        !sameFile -> sb.append('a' + fileOf(m.from))
                        !sameRank -> sb.append('1' + rankOf(m.from))
                        else -> sb.append(sqName(m.from))
                    }
                }
                if (capture) sb.append('x')
                sb.append(sqName(m.to))
            }
        }
        val after = play(m)
        if (after.inCheck(after.whiteToMove)) sb.append(if (after.legalMoves().isEmpty()) "#" else "+")
        return sb.toString()
    }

    companion object {
        private val KNIGHT = arrayOf(
            intArrayOf(1, 2), intArrayOf(2, 1), intArrayOf(2, -1), intArrayOf(1, -2),
            intArrayOf(-1, -2), intArrayOf(-2, -1), intArrayOf(-2, 1), intArrayOf(-1, 2),
        )
        private val KING = arrayOf(
            intArrayOf(1, 0), intArrayOf(1, 1), intArrayOf(0, 1), intArrayOf(-1, 1),
            intArrayOf(-1, 0), intArrayOf(-1, -1), intArrayOf(0, -1), intArrayOf(1, -1),
        )
        private val ROOK_DIRS = arrayOf(intArrayOf(1, 0), intArrayOf(-1, 0), intArrayOf(0, 1), intArrayOf(0, -1))
        private val BISHOP_DIRS = arrayOf(intArrayOf(1, 1), intArrayOf(1, -1), intArrayOf(-1, 1), intArrayOf(-1, -1))
        private val PT = mapOf('K' to "R", 'Q' to "D", 'R' to "T", 'B' to "B", 'N' to "C")

        private fun at(f: Int, r: Int): Int? = if (f in 0..7 && r in 0..7) r * 8 + f else null

        /** Direitos de roque deduzidos das posições do rei e das torres. */
        fun inferCastling(board: CharArray): String {
            val sb = StringBuilder()
            if (board[4] == 'K') {
                if (board[7] == 'R') sb.append('K')
                if (board[0] == 'R') sb.append('Q')
            }
            if (board[60] == 'k') {
                if (board[63] == 'r') sb.append('k')
                if (board[56] == 'r') sb.append('q')
            }
            return sb.toString().ifEmpty { "-" }
        }
    }
}
