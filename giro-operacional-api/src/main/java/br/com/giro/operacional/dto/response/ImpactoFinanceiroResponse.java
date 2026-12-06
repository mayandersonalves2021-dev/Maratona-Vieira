package br.com.giro.operacional.dto.response;

import br.com.giro.operacional.domain.enums.StatusChamado;
import java.math.BigDecimal;

public record ImpactoFinanceiroResponse(
        Long chamadoId,
        String titulo,
        StatusChamado status,
        String setorPrincipal,
        BigDecimal horasEmAberto,
        BigDecimal vendaMediaHora,
        BigDecimal fatorImpacto,
        BigDecimal perdaEstimadaReais,
        BigDecimal custoReposicaoRef,
        BigDecimal receitaProtegidaReais
) {
}
