package br.com.giro.operacional.repository;

import br.com.giro.operacional.domain.MelhoriaVoto;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MelhoriaVotoRepository extends JpaRepository<MelhoriaVoto, Long> {

    boolean existsByChamadoIdAndUsuarioId(Long chamadoId, Long usuarioId);
}
