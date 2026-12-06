package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.HistoricoStatus;
import br.com.giro.operacional.domain.enums.StatusChamado;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HistoricoStatusRepository extends JpaRepository<HistoricoStatus, Long> {

    List<HistoricoStatus> findByChamadoIdOrderByDataHoraAsc(Long chamadoId);

    Optional<HistoricoStatus> findFirstByChamadoIdAndStatusNovoOrderByDataHoraDesc(
            Long chamadoId,
            StatusChamado statusNovo
    );
}
