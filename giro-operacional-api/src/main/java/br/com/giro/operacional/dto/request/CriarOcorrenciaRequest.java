package br.com.giro.operacional.dto.request;

import br.com.giro.operacional.domain.enums.ModuloOperacional;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CriarOcorrenciaRequest(
        @NotNull(message = "Módulo operacional é obrigatório.")
        ModuloOperacional modulo,

        @Size(max = 100, message = "itemChave deve ter no máximo 100 caracteres.")
        String itemChave,

        @NotBlank(message = "Título da ocorrência é obrigatório.")
        @Size(max = 160, message = "Título deve ter no máximo 160 caracteres.")
        String titulo,

        String observacao
) {
}
