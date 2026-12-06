package br.com.giro.operacional.controller;

import br.com.giro.operacional.dto.request.CriarOcorrenciaRequest;
import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.security.UsuarioAutenticado;
import br.com.giro.operacional.service.OcorrenciaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ocorrencias")
@RequiredArgsConstructor
@Tag(name = "Ocorrências", description = "Registro e agrupamento multi-setor de ocorrências")
public class OcorrenciaController {

    private final OcorrenciaService ocorrenciaService;

    @PostMapping
    @Operation(summary = "Registra nova ocorrência ou agrupa em chamado aberto equivalente")
    public ResponseEntity<ChamadoAgrupadoResponse> registrar(
            @Valid @RequestBody CriarOcorrenciaRequest request,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        ChamadoAgrupadoResponse response = ocorrenciaService.registrar(
                request,
                usuario.getUsuarioId(),
                usuario.getSetorId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
