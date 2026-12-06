package br.com.giro.operacional.dto.request;

import br.com.giro.operacional.domain.enums.StatusChamado;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

@Schema(description = "Payload para atualização de status de um chamado agrupado")
public record AtualizarStatusRequest(
        @Schema(description = "Novo status do chamado", example = "EM_ACAO")
        @NotNull(message = "Novo status é obrigatório.")
        StatusChamado status
) {
}
