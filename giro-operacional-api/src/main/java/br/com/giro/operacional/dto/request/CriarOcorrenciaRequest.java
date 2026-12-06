package br.com.giro.operacional.dto.request;

import br.com.giro.operacional.domain.enums.ModuloOperacional;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Schema(description = "Payload para registro de nova ocorrência operacional ou sugestão de melhoria")
public record CriarOcorrenciaRequest(
        @Schema(description = "Módulo operacional de destino", example = "LOGISTICA_INSUMOS")
        @NotNull(message = "Módulo operacional é obrigatório.")
        ModuloOperacional modulo,

        @Schema(description = "Chave normalizada opcional; se omitida, é gerada a partir do título", example = "falta_papel_filme")
        @Size(max = 100, message = "itemChave deve ter no máximo 100 caracteres.")
        String itemChave,

        @Schema(description = "Título resumido da ocorrência ou sugestão", example = "Falta de papel filme PVC")
        @NotBlank(message = "Título da ocorrência é obrigatório.")
        @Size(max = 160, message = "Título deve ter no máximo 160 caracteres.")
        String titulo,

        @Schema(description = "Detalhes adicionais do setor", example = "Acabou o rolo na bancada principal.")
        String observacao
) {
}
