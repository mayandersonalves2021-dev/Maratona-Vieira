package br.com.giro.operacional.service;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.HistoricoStatus;
import br.com.giro.operacional.domain.MetricaPdvSetor;
import br.com.giro.operacional.domain.OcorrenciaSetor;
import br.com.giro.operacional.domain.Setor;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.dto.response.DashboardExecutivoResponse;
import br.com.giro.operacional.dto.response.ImpactoFinanceiroResponse;
import br.com.giro.operacional.dto.response.SetorContagemResponse;
import br.com.giro.operacional.exception.RecursoNaoEncontradoException;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import br.com.giro.operacional.repository.MetricaPdvSetorRepository;
import br.com.giro.operacional.repository.OcorrenciaSetorRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ImpactoFinanceiroService {

    private static final String FAIXA_PADRAO = "GERAL";

    private final ChamadoAgrupadoRepository chamadoRepository;
    private final OcorrenciaSetorRepository ocorrenciaRepository;
    private final MetricaPdvSetorRepository metricaRepository;
    private final HistoricoStatusRepository historicoStatusRepository;
    private final ChamadoService chamadoService;

    @Transactional(readOnly = true)
    public ImpactoFinanceiroResponse calcularImpacto(Long chamadoId) {
        ChamadoAgrupado chamado = chamadoService.buscarPorId(chamadoId);
        List<OcorrenciaSetor> ocorrencias = ocorrenciaRepository.findByChamadoIdOrderByCriadoEmAsc(chamadoId);
        if (ocorrencias.isEmpty()) {
            throw new RecursoNaoEncontradoException("Nenhuma ocorrência encontrada para o chamado: " + chamadoId);
        }

        Setor setorPrincipal = ocorrencias.get(0).getSetor();
        MetricaPdvSetor metrica = metricaRepository.findBySetorIdAndFaixaHora(setorPrincipal.getId(), FAIXA_PADRAO)
                .orElseThrow(() -> new RecursoNaoEncontradoException(
                        "Métrica PDV não encontrada para o setor: " + setorPrincipal.getNome()));

        LocalDateTime fim = resolverDataFim(chamado);
        long minutosAbertos = Math.max(1L, Duration.between(chamado.getCriadoEm(), fim).toMinutes());
        BigDecimal horasEmAberto = BigDecimal.valueOf(minutosAbertos)
                .divide(BigDecimal.valueOf(60), 2, RoundingMode.HALF_UP);

        BigDecimal perdaEstimada = metrica.getVendaMediaHora()
                .multiply(horasEmAberto)
                .multiply(metrica.getFatorImpacto())
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal receitaProtegida = chamado.getStatus() == StatusChamado.RESOLVIDO
                ? metrica.getVendaMediaHora().multiply(metrica.getFatorImpacto()).setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        return new ImpactoFinanceiroResponse(
                chamado.getId(),
                chamado.getTitulo(),
                chamado.getStatus(),
                setorPrincipal.getNome(),
                horasEmAberto,
                metrica.getVendaMediaHora(),
                metrica.getFatorImpacto(),
                perdaEstimada,
                metrica.getCustoInsumoRef(),
                receitaProtegida
        );
    }

    @Transactional(readOnly = true)
    public DashboardExecutivoResponse gerarDashboardExecutivo(Long usuarioId) {
        List<ChamadoAgrupado> todos = chamadoRepository.findAll();

        long abertos = todos.stream().filter(c -> c.getStatus() != StatusChamado.RESOLVIDO).count();
        long resolvidos = todos.stream().filter(c -> c.getStatus() == StatusChamado.RESOLVIDO).count();
        long escalados = todos.stream()
                .filter(c -> c.getStatus() != StatusChamado.RESOLVIDO && c.getNivelAtual() >= 2)
                .count();

        BigDecimal perdaAcumulada = BigDecimal.ZERO;
        BigDecimal receitaProtegidaTotal = BigDecimal.ZERO;

        for (ChamadoAgrupado chamado : todos) {
            List<OcorrenciaSetor> ocorrencias = ocorrenciaRepository.findByChamadoIdOrderByCriadoEmAsc(chamado.getId());
            if (ocorrencias.isEmpty()) {
                continue;
            }
            ImpactoFinanceiroResponse impacto = calcularImpacto(chamado.getId());
            if (chamado.getStatus() != StatusChamado.RESOLVIDO) {
                perdaAcumulada = perdaAcumulada.add(impacto.perdaEstimadaReais());
            } else {
                receitaProtegidaTotal = receitaProtegidaTotal.add(impacto.receitaProtegidaReais());
            }
        }

        Map<String, Long> gargalos = new LinkedHashMap<>();
        for (OcorrenciaSetor o : ocorrenciaRepository.findAll()) {
            gargalos.merge(o.getSetor().getNome(), 1L, Long::sum);
        }

        List<SetorContagemResponse> rankingGargalos = gargalos.entrySet().stream()
                .map(e -> new SetorContagemResponse(e.getKey(), e.getValue()))
                .sorted(Comparator.comparingLong(SetorContagemResponse::quantidade).reversed())
                .toList();

        List<ChamadoAgrupadoResponse> criticos = todos.stream()
                .sorted(Comparator
                        .comparing((ChamadoAgrupado c) -> c.getStatus() == StatusChamado.RESOLVIDO)
                        .thenComparing(Comparator.comparingInt(ChamadoAgrupado::getNivelAtual).reversed())
                        .thenComparing(ChamadoAgrupado::getCriadoEm, Comparator.reverseOrder()))
                .limit(20)
                .map(c -> chamadoService.toResponse(c, usuarioId))
                .toList();

        return new DashboardExecutivoResponse(
                abertos,
                resolvidos,
                escalados,
                perdaAcumulada.setScale(2, RoundingMode.HALF_UP),
                receitaProtegidaTotal.setScale(2, RoundingMode.HALF_UP),
                rankingGargalos,
                criticos
        );
    }

    private LocalDateTime resolverDataFim(ChamadoAgrupado chamado) {
        if (chamado.getStatus() != StatusChamado.RESOLVIDO) {
            return LocalDateTime.now();
        }
        return historicoStatusRepository
                .findFirstByChamadoIdAndStatusNovoOrderByDataHoraDesc(chamado.getId(), StatusChamado.RESOLVIDO)
                .map(HistoricoStatus::getDataHora)
                .orElseGet(LocalDateTime::now);
    }
}
