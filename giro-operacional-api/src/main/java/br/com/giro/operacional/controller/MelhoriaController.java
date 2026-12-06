package br.com.giro.operacional.controller;

import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.security.UsuarioAutenticado;
import br.com.giro.operacional.service.MelhoriaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/melhorias")
@RequiredArgsConstructor
@Tag(name = "Melhorias Contínuas", description = "Apoio e votação única em sugestões da equipe")
public class MelhoriaController {

    private final MelhoriaService melhoriaService;

    @PostMapping("/{id}/apoiar")
    @Operation(
            summary = "Registra apoio único do colaborador em uma melhoria",
            description = "Garante no máximo 1 voto por colaborador em melhorias_votos e incrementa o contador do chamado."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Apoio registrado com sucesso"),
            @ApiResponse(responseCode = "401", description = "Token Bearer ausente ou inválido"),
            @ApiResponse(responseCode = "404", description = "Melhoria não encontrada"),
            @ApiResponse(responseCode = "422", description = "Colaborador já votou ou item não pertence a Melhorias Contínuas")
    })
    public ResponseEntity<ChamadoAgrupadoResponse> apoiar(
            @Parameter(description = "ID do chamado de melhoria", example = "1") @PathVariable Long id,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return ResponseEntity.ok(melhoriaService.apoiar(id, usuario.getUsuarioId()));
    }
}
