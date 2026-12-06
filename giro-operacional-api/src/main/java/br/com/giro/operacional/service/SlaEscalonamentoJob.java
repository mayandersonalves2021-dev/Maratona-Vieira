package br.com.giro.operacional.service;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.HistoricoStatus;
import br.com.giro.operacional.domain.enums.NivelEscalonamento;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import java.time.LocalDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class SlaEscalonamentoJob {

    private final ChamadoAgrupadoRepository chamadoRepository;
    private final HistoricoStatusRepository historicoStatusRepository;

    @Scheduled(fixedRate = 60000)
    @Transactional
    public void verificarSlaChamadosAbertos() {
        LocalDateTime agora = LocalDateTime.now();
        List<ChamadoAgrupado> abertos = chamadoRepository.findByStatusNot(StatusChamado.RESOLVIDO);

        for (ChamadoAgrupado chamado : abertos) {
            if (agora.isAfter(chamado.getSlaLimiteEm())
                    && chamado.getNivelAtual() < NivelEscalonamento.N2_GERENCIA.getCodigo()) {
                promoverNivel(chamado, NivelEscalonamento.N2_GERENCIA.getCodigo());
            } else if (agora.isAfter(chamado.getSlaLimiteEm().plusMinutes(30))
                    && chamado.getNivelAtual() < NivelEscalonamento.N3_DIRETORIA.getCodigo()) {
                promoverNivel(chamado, NivelEscalonamento.N3_DIRETORIA.getCodigo());
            }
        }
    }

    private void promoverNivel(ChamadoAgrupado chamado, int nivelDestino) {
        chamado.escalarParaNivel(nivelDestino);
        chamadoRepository.save(chamado);
        historicoStatusRepository.save(new HistoricoStatus(
                chamado,
                chamado.getStatus(),
                chamado.getStatus(),
                nivelDestino,
                null
        ));
    }
}
