package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.UsuarioIntegrado;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UsuarioIntegradoRepository extends JpaRepository<UsuarioIntegrado, Long> {

    @EntityGraph(attributePaths = "setor")
    Optional<UsuarioIntegrado> findByTokenAcesso(String tokenAcesso);
}
