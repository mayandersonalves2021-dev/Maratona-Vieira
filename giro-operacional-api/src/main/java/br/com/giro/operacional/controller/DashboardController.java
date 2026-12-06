package br.com.giro.operacional.controller;

import br.com.giro.operacional.dto.response.DashboardExecutivoResponse;
import br.com.giro.operacional.security.UsuarioAutenticado;
import br.com.giro.operacional.service.ImpactoFinanceiroService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
@Tag(name = "Dashboard Executivo", description = "KPIs financeiros, gargalos por setor e chamados escalados")
public class DashboardController {

    private final ImpactoFinanceiroService impactoFinanceiroService;

    @GetMapping("/executivo")
    @Operation(summary = "Consolida KPIs executivos, perda acumulada e receita protegida")
    public ResponseEntity<DashboardExecutivoResponse> obterDashboard(
            @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return ResponseEntity.ok(impactoFinanceiroService.gerarDashboardExecutivo(usuario.getUsuarioId()));
    }
}
