package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.Setor;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SetorRepository extends JpaRepository<Setor, Long> {

    Optional<Setor> findByNomeIgnoreCase(String nome);
}
