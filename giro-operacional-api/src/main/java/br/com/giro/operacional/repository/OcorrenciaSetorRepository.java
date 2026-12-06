package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.OcorrenciaSetor;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OcorrenciaSetorRepository extends JpaRepository<OcorrenciaSetor, Long> {

    List<OcorrenciaSetor> findByChamadoIdOrderByCriadoEmAsc(Long chamadoId);

    @Query("SELECT COUNT(DISTINCT o.setor.id) FROM OcorrenciaSetor o WHERE o.chamado.id = :chamadoId")
    long countSetoresDistintosByChamadoId(@Param("chamadoId") Long chamadoId);
}
