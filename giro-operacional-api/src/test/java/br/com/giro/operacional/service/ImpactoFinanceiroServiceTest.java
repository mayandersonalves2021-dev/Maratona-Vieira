package br.com.giro.operacional.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.MetricaPdvSetor;
import br.com.giro.operacional.domain.OcorrenciaSetor;
import br.com.giro.operacional.domain.Setor;
import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.PerfilAcesso;
import br.com.giro.operacional.dto.response.ImpactoFinanceiroResponse;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import br.com.giro.operacional.repository.MetricaPdvSetorRepository;
import br.com.giro.operacional.repository.OcorrenciaSetorRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ImpactoFinanceiroServiceTest {

    @Mock
    private ChamadoAgrupadoRepository chamadoRepository;

    @Mock
    private OcorrenciaSetorRepository ocorrenciaRepository;

    @Mock
    private MetricaPdvSetorRepository metricaRepository;

    @Mock
    private HistoricoStatusRepository historicoStatusRepository;

    @Mock
    private ChamadoService chamadoService;

    @InjectMocks
    private ImpactoFinanceiroService impactoFinanceiroService;

    @Test
    void deveCalcularPerdaEstimadaECustoDeReposicao() {
        Setor padaria = new Setor("Padaria", "PDV-PAD-01");
        UsuarioIntegrado usuario = new UsuarioIntegrado(
                "ERP-1001", "Ana Paula", PerfilAcesso.COLABORADOR, padaria, "token-colab-padaria");
        ChamadoAgrupado chamado = new ChamadoAgrupado(
                ModuloOperacional.LOGISTICA_INSUMOS,
                "falta_tigela_descartavel",
                "Falta de tigela descartável",
                LocalDateTime.now().plusMinutes(30)
        );
        OcorrenciaSetor ocorrencia = new OcorrenciaSetor(chamado, padaria, usuario, "Sem estoque");
        MetricaPdvSetor metrica = new MetricaPdvSetor(
                padaria,
                "GERAL",
                new BigDecimal("1850.00"),
                new BigDecimal("0.3500"),
                new BigDecimal("120.00")
        );

        when(chamadoService.buscarPorId(1L)).thenReturn(chamado);
        when(ocorrenciaRepository.findByChamadoIdOrderByCriadoEmAsc(1L)).thenReturn(List.of(ocorrencia));
        when(metricaRepository.findBySetorIdAndFaixaHora(padaria.getId(), "GERAL")).thenReturn(Optional.of(metrica));

        ImpactoFinanceiroResponse response = impactoFinanceiroService.calcularImpacto(1L);

        assertEquals("Padaria", response.setorPrincipal());
        assertEquals(new BigDecimal("120.00"), response.custoReposicaoRef());
        assertTrue(response.perdaEstimadaReais().compareTo(BigDecimal.ZERO) > 0);
        assertEquals(new BigDecimal("0.00"), response.receitaProtegidaReais());
    }
}
