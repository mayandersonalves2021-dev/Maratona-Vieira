package br.com.giro.operacional.controller;

import br.com.giro.operacional.security.UsuarioAutenticado;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@Tag(name = "Autenticação", description = "Contexto do colaborador autenticado via token interno")
public class AuthContextController {

    @GetMapping("/me")
    @Operation(
            summary = "Retorna usuário, setor e perfil do token ativo",
            description = "Identifica automaticamente o colaborador/gestor a partir do token Bearer enviado no cabeçalho Authorization."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Contexto retornado com sucesso"),
            @ApiResponse(responseCode = "401", description = "Token Bearer ausente ou inválido")
    })
    public ResponseEntity<Map<String, Object>> obterContexto(@AuthenticationPrincipal UsuarioAutenticado usuario) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("usuarioId", usuario.getUsuarioId());
        body.put("matriculaErp", usuario.getMatriculaErp());
        body.put("nome", usuario.getNome());
        body.put("perfil", usuario.getPerfil().name());
        body.put("setorId", usuario.getSetorId());
        body.put("setor", usuario.getSetorNome());
        return ResponseEntity.ok(body);
    }
}
