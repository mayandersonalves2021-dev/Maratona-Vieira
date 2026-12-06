package br.com.giro.operacional.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final TokenAuthenticationFilter tokenAuthenticationFilter;
    private final AccessDeniedHandlerImpl accessDeniedHandler;
    private final ObjectMapper objectMapper;

    public SecurityConfig(
            TokenAuthenticationFilter tokenAuthenticationFilter,
            AccessDeniedHandlerImpl accessDeniedHandler,
            ObjectMapper objectMapper
    ) {
        this.tokenAuthenticationFilter = tokenAuthenticationFilter;
        this.accessDeniedHandler = accessDeniedHandler;
        this.objectMapper = objectMapper;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .accessDeniedHandler(accessDeniedHandler)
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpStatus.UNAUTHORIZED.value());
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            Map<String, Object> body = new LinkedHashMap<>();
                            body.put("timestamp", LocalDateTime.now().toString());
                            body.put("status", HttpStatus.UNAUTHORIZED.value());
                            body.put("error", HttpStatus.UNAUTHORIZED.getReasonPhrase());
                            body.put("message", "Token Bearer ausente ou inválido.");
                            body.put("path", request.getRequestURI());
                            objectMapper.writeValue(response.getOutputStream(), body);
                        })
                )
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/",
                                "/index.html",
                                "/colaborador.html",
                                "/gerencia.html",
                                "/partials/**",
                                "/assets/**",
                                "/favicon.ico",
                                "/error",
                                "/swagger-ui.html",
                                "/swagger-ui/**",
                                "/v3/api-docs/**"
                        ).permitAll()
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/me").hasAnyRole("COLABORADOR", "SUPERVISOR", "GERENTE", "DIRETOR")
                        .requestMatchers(HttpMethod.POST, "/api/ocorrencias").hasAnyRole("COLABORADOR", "SUPERVISOR", "GERENTE", "DIRETOR")
                        .requestMatchers(HttpMethod.GET, "/api/chamados").hasAnyRole("COLABORADOR", "SUPERVISOR", "GERENTE", "DIRETOR")
                        .requestMatchers(HttpMethod.POST, "/api/melhorias/*/apoiar").hasAnyRole("COLABORADOR", "SUPERVISOR", "GERENTE", "DIRETOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/chamados/*/status").hasAnyRole("SUPERVISOR", "GERENTE", "DIRETOR")
                        .requestMatchers(HttpMethod.GET, "/api/chamados/*/impacto").hasAnyRole("SUPERVISOR", "GERENTE", "DIRETOR")
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/executivo").hasAnyRole("GERENTE", "DIRETOR")
                        .anyRequest().authenticated()
                )
                .addFilterBefore(tokenAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }
}
