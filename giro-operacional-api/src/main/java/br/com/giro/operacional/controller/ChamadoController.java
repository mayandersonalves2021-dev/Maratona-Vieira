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
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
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
    @Operation(
            summary = "Lista chamados agrupados com filtros opcionais",
            description = "Permite filtrar por módulo, status, nível de escalonamento, setorId ou nome do setor, retornando contagemPorSetor."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Lista de chamados retornada com sucesso"),
            @ApiResponse(responseCode = "401", description = "Token Bearer ausente ou inválido")
    })
    public ResponseEntity<List<ChamadoAgrupadoResponse>> listar(
            @Parameter(description = "Módulo operacional") @RequestParam(required = false) ModuloOperacional modulo,
            @Parameter(description = "Status do chamado") @RequestParam(required = false) StatusChamado status,
            @Parameter(description = "Nível de escalonamento (1, 2 ou 3)", example = "2") @RequestParam(required = false) Integer nivelAtual,
            @Parameter(description = "ID do setor", example = "1") @RequestParam(required = false) Long setorId,
            @Parameter(description = "Nome do setor", example = "Padaria") @RequestParam(required = false) String setor,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return ResponseEntity.ok(chamadoService.listar(
                modulo, status, nivelAtual, setorId, setor, usuario.getUsuarioId()
        ));
    }

    @PatchMapping("/{id}/status")
    @Operation(
            summary = "Atualiza o status do chamado (EM_ACAO ou RESOLVIDO) e grava auditoria",
            description = "Restrito a SUPERVISOR, GERENTE e DIRETOR. Registra a transição em historico_status."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Status atualizado com sucesso"),
            @ApiResponse(responseCode = "400", description = "Requisição inválida"),
            @ApiResponse(responseCode = "401", description = "Token Bearer ausente ou inválido"),
            @ApiResponse(responseCode = "403", description = "Perfil sem permissão (exige SUPERVISOR, GERENTE ou DIRETOR)"),
            @ApiResponse(responseCode = "404", description = "Chamado não encontrado"),
            @ApiResponse(responseCode = "422", description = "Transição de status inválida")
    })
    public ResponseEntity<ChamadoAgrupadoResponse> atualizarStatus(
            @Parameter(description = "ID do chamado agrupado", example = "1") @PathVariable Long id,
            @Valid @RequestBody AtualizarStatusRequest request,
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return ResponseEntity.ok(chamadoService.atualizarStatus(id, request, usuario.getUsuarioId()));
    }

    @GetMapping("/{id}/impacto")
    @Operation(
            summary = "Calcula perda estimada e custo de reposição do chamado",
            description = "Restrito a SUPERVISOR, GERENTE e DIRETOR. Cruza tempo aberto com metricas_pdv_setor."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Impacto financeiro calculado com sucesso"),
            @ApiResponse(responseCode = "401", description = "Token Bearer ausente ou inválido"),
            @ApiResponse(responseCode = "403", description = "Perfil sem permissão"),
            @ApiResponse(responseCode = "404", description = "Chamado ou métrica PDV não encontrados")
    })
    public ResponseEntity<ImpactoFinanceiroResponse> calcularImpacto(
            @Parameter(description = "ID do chamado agrupado", example = "1") @PathVariable Long id) {
        return ResponseEntity.ok(impactoFinanceiroService.calcularImpacto(id));
    }
}
