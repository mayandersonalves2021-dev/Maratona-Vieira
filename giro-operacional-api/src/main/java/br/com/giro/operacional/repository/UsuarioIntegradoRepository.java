package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.UsuarioIntegrado;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UsuarioIntegradoRepository extends JpaRepository<UsuarioIntegrado, Long> {

    Optional<UsuarioIntegrado> findByTokenAcesso(String tokenAcesso);
}
