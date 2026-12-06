package br.com.giro.operacional.controller;

import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.dto.request.AtualizarStatusRequest;
import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.dto.response.ImpactoFinanceiroResponse;
import br.com.giro.operacional.security.UsuarioAutenticado;
import br.com.giro.operacional.service.ChamadoService;
import br.com.giro.operacional.service.ImpactoFinanceiroService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/chamados")
@RequiredArgsConstructor
@Tag(name = "Chamados", description = "Listagem, transição de status e cálculo de impacto financeiro")
public class ChamadoController {

    private final ChamadoService chamadoService;
    private final ImpactoFinanceiroService impactoFinanceiroService;

    @GetMapping
    @Operation(summary = "Lista chamados agrupados com filtros opcionais")
    public ResponseEntity<List<ChamadoAgrupadoResponse>> listar(
            @RequestParam(required = false) ModuloOperacional modulo,
            @RequestParam(required = false) StatusChamado status,
            @RequestParam(required = false) Integer nivelAtual,
            @RequestParam(required = false) Long setorId,
            @RequestParam(required = false) String setor,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return ResponseEntity.ok(chamadoService.listar(
                modulo, status, nivelAtual, setorId, setor, usuario.getUsuarioId()
        ));
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Atualiza o status do chamado (EM_ACAO ou RESOLVIDO) e grava auditoria")
    public ResponseEntity<ChamadoAgrupadoResponse> atualizarStatus(
            @PathVariable Long id,
            @Valid @RequestBody AtualizarStatusRequest request,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return ResponseEntity.ok(chamadoService.atualizarStatus(id, request, usuario.getUsuarioId()));
    }

    @GetMapping("/{id}/impacto")
    @Operation(summary = "Calcula perda estimada e custo de reposição do chamado")
    public ResponseEntity<ImpactoFinanceiroResponse> calcularImpacto(@PathVariable Long id) {
        return ResponseEntity.ok(impactoFinanceiroService.calcularImpacto(id));
    }
}
