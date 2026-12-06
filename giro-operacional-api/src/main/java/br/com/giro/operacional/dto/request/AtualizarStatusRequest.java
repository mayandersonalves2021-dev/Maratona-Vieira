package br.com.giro.operacional.dto.request;

import br.com.giro.operacional.domain.enums.StatusChamado;
import jakarta.validation.constraints.NotNull;

public record AtualizarStatusRequest(
        @NotNull(message = "Novo status é obrigatório.")
        StatusChamado status
) {
}
