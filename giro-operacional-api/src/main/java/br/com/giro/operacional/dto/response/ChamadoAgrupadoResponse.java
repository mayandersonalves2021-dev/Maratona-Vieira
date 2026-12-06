package br.com.giro.operacional.dto.response;

import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.StatusChamado;
import java.time.LocalDateTime;
import java.util.List;

public record ChamadoAgrupadoResponse(
        Long id,
        ModuloOperacional modulo,
        String itemChave,
        String titulo,
        StatusChamado status,
        int nivelAtual,
        boolean escalonado,
        int totalOcorrencias,
        long slaRestanteMinutos,
        List<SetorContagemResponse> contagemPorSetor,
        List<String> observacoes,
        LocalDateTime criadoEm,
        LocalDateTime slaLimiteEm,
        boolean usuarioApoiou
) {
}
