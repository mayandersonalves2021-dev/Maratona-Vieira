package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.StatusChamado;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChamadoAgrupadoRepository extends JpaRepository<ChamadoAgrupado, Long> {

    Optional<ChamadoAgrupado> findFirstByModuloAndItemChaveAndStatusNot(
            ModuloOperacional modulo,
            String itemChave,
            StatusChamado statusExcluido
    );

    List<ChamadoAgrupado> findByStatusNot(StatusChamado statusExcluido);

    long countByModuloAndItemChaveAndCriadoEmAfter(
            ModuloOperacional modulo,
            String itemChave,
            LocalDateTime desde
    );

    @Query("""
            SELECT DISTINCT c FROM ChamadoAgrupado c
            WHERE (:modulo IS NULL OR c.modulo = :modulo)
              AND (:status IS NULL OR c.status = :status)
              AND (:nivelAtual IS NULL OR c.nivelAtual = :nivelAtual)
              AND (:setorId IS NULL OR EXISTS (
                    SELECT 1 FROM OcorrenciaSetor o
                    WHERE o.chamado = c AND o.setor.id = :setorId
              ))
              AND (CAST(:setorNome AS string) IS NULL OR EXISTS (
                    SELECT 1 FROM OcorrenciaSetor o
                    WHERE o.chamado = c AND LOWER(o.setor.nome) = CAST(:setorNome AS string)
              ))
            ORDER BY c.nivelAtual DESC, c.criadoEm DESC
            """)
    List<ChamadoAgrupado> buscarComFiltros(
            @Param("modulo") ModuloOperacional modulo,
            @Param("status") StatusChamado status,
            @Param("nivelAtual") Integer nivelAtual,
            @Param("setorId") Long setorId,
            @Param("setorNome") String setorNome
    );
}
