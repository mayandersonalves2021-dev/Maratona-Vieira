package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.MetricaPdvSetor;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MetricaPdvSetorRepository extends JpaRepository<MetricaPdvSetor, Long> {

    Optional<MetricaPdvSetor> findBySetorIdAndFaixaHora(Long setorId, String faixaHora);
}
