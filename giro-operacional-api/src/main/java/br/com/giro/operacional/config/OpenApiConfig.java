package br.com.giro.operacional.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    private static final String SECURITY_SCHEME_NAME = "BearerAuth";

    @Bean
    public OpenAPI giroOperacionalOpenAPI() {
        return new OpenAPI()
                .info(new Info()
                        .title("Giro Operacional API")
                        .version("1.0.0")
                        .description("""
                                API REST de Comunicação Operacional Integrada, Motor de SLA e Inteligência de Perdas no Varejo.

                                **Autenticação (Bearer Token):**
                                Clique em **Authorize** e informe um dos tokens de seed do MVP:
                                - `token-colab-padaria` (COLABORADOR - Padaria)
                                - `token-colab-frios` (COLABORADOR - Frios)
                                - `token-colab-caixas` (COLABORADOR - Caixas)
                                - `token-supervisor-loja` (SUPERVISOR)
                                - `token-gerente-loja` (GERENTE)
                                - `token-diretor-rede` (DIRETOR)
                                """)
                        .contact(new Contact().name("Equipe Giro Operacional")))
                .servers(List.of(new Server().url("http://localhost:8080").description("Ambiente Local")))
                .addSecurityItem(new SecurityRequirement().addList(SECURITY_SCHEME_NAME))
                .components(new Components().addSecuritySchemes(
                        SECURITY_SCHEME_NAME,
                        new SecurityScheme()
                                .name(SECURITY_SCHEME_NAME)
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("Token Interno")
                                .description("Informe o token do colaborador/gestor cadastrado em usuarios_integrados.token_acesso")
                ));
    }
}
