package app.xadrezvisao.ui

import app.xadrezvisao.Analysis
import app.xadrezvisao.chess.sqName

/** Textos do resultado, em português. */
object ResultFormatter {
    fun title(a: Analysis): String {
        val side = if (a.userIsWhite) "Brancas" else "Pretas"
        val best = a.moves.firstOrNull() ?: return "$side: sem lance"
        return "$side: ${best.san}"
    }

    fun details(a: Analysis): String {
        val sb = StringBuilder()
        val best = a.moves.firstOrNull()
        if (best != null) {
            sb.append("${sqName(best.from)} → ${sqName(best.to)}")
            if (best.score.isNotEmpty()) sb.append("   avaliação ${best.score}")
            val others = a.moves.drop(1)
            if (others.isNotEmpty()) {
                sb.append("\nOutras: ")
                sb.append(others.joinToString("   ") { "${it.san} (${it.score})" })
            }
        }
        a.error?.let {
            if (sb.isNotEmpty()) sb.append('\n')
            sb.append(it)
        }
        for (n in a.notes) {
            if (sb.isNotEmpty()) sb.append('\n')
            sb.append(n)
        }
        return sb.toString()
    }
}
