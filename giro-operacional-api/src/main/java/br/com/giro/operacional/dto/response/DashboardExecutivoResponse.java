package br.com.giro.operacional.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record DashboardExecutivoResponse(
        long totalChamadosAbertos,
        long totalChamadosResolvidos,
        long chamadosEscalados,
        BigDecimal perdaAcumuladaReais,
        BigDecimal receitaProtegidaTotalReais,
        List<SetorContagemResponse> rankingGargalosPorSetor,
        List<ChamadoAgrupadoResponse> chamadosCriticos
) {
}
