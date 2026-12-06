package br.com.giro.operacional.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.HistoricoStatus;
import br.com.giro.operacional.domain.MetricaPdvSetor;
import br.com.giro.operacional.domain.OcorrenciaSetor;
import br.com.giro.operacional.domain.Setor;
import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.PerfilAcesso;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.dto.response.ImpactoFinanceiroResponse;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import br.com.giro.operacional.repository.MetricaPdvSetorRepository;
import br.com.giro.operacional.repository.OcorrenciaSetorRepository;
import java.lang.reflect.Field;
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

    private static void setField(Object target, String fieldName, Object value) throws Exception {
        Field field = target.getClass().getDeclaredField(fieldName);
        field.setAccessible(true);
        field.set(target, value);
    }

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
        assertEquals(new BigDecimal("1.00"), response.horasEmAberto());
        assertEquals(new BigDecimal("120.00"), response.custoReposicaoRef());
        assertEquals(new BigDecimal("647.50"), response.perdaEstimadaReais());
        assertEquals(new BigDecimal("0.00"), response.receitaProtegidaReais());
    }

    @Test
    void deveSomarSetoresUnicosELimitarTetoDe8Horas() throws Exception {
        Setor padaria = new Setor("Padaria", "PDV-PAD-01");
        Setor frios = new Setor("Frios", "PDV-FRI-02");
        setField(padaria, "id", 1L);
        setField(frios, "id", 2L);

        UsuarioIntegrado ana = new UsuarioIntegrado(
                "ERP-1001", "Ana Paula", PerfilAcesso.COLABORADOR, padaria, "token-colab-padaria");
        UsuarioIntegrado carlos = new UsuarioIntegrado(
                "ERP-1002", "Carlos Silva", PerfilAcesso.COLABORADOR, frios, "token-colab-frios");

        ChamadoAgrupado chamado = new ChamadoAgrupado(
                ModuloOperacional.LOGISTICA_INSUMOS,
                "falta_tigela_descartavel",
                "Falta de tigela descartável",
                LocalDateTime.now().minusHours(47)
        );
        setField(chamado, "criadoEm", LocalDateTime.now().minusHours(48));

        OcorrenciaSetor oc1 = new OcorrenciaSetor(chamado, padaria, ana, "Padaria zerada");
        OcorrenciaSetor oc2 = new OcorrenciaSetor(chamado, frios, carlos, "Frios zerado");
        OcorrenciaSetor oc3 = new OcorrenciaSetor(chamado, padaria, ana, "Reforço Padaria");

        MetricaPdvSetor metricaPadaria = new MetricaPdvSetor(
                padaria, "GERAL", new BigDecimal("1850.00"), new BigDecimal("0.3500"), new BigDecimal("120.00"));
        MetricaPdvSetor metricaFrios = new MetricaPdvSetor(
                frios, "GERAL", new BigDecimal("2100.00"), new BigDecimal("0.3000"), new BigDecimal("110.00"));

        when(chamadoService.buscarPorId(2L)).thenReturn(chamado);
        when(ocorrenciaRepository.findByChamadoIdOrderByCriadoEmAsc(2L)).thenReturn(List.of(oc1, oc2, oc3));
        when(metricaRepository.findBySetorIdAndFaixaHora(1L, "GERAL")).thenReturn(Optional.of(metricaPadaria));
        when(metricaRepository.findBySetorIdAndFaixaHora(2L, "GERAL")).thenReturn(Optional.of(metricaFrios));

        ImpactoFinanceiroResponse response = impactoFinanceiroService.calcularImpacto(2L);

        assertEquals(new BigDecimal("8.00"), response.horasEmAberto());
        assertEquals(new BigDecimal("230.00"), response.custoReposicaoRef());
        assertEquals(new BigDecimal("10220.00"), response.perdaEstimadaReais());
    }

    @Test
    void deveZerarPerdaPdvParaMelhoriasEFeedbacks() {
        Setor padaria = new Setor("Padaria", "PDV-PAD-01");
        UsuarioIntegrado usuario = new UsuarioIntegrado(
                "ERP-1001", "Ana Paula", PerfilAcesso.COLABORADOR, padaria, "token-colab-padaria");
        ChamadoAgrupado melhoria = new ChamadoAgrupado(
                ModuloOperacional.MELHORIAS_CONTINUAS,
                "kit_reposicao_rapida",
                "Kit rápido de reposição",
                LocalDateTime.now().plusHours(2)
        );
        OcorrenciaSetor ocorrencia = new OcorrenciaSetor(melhoria, padaria, usuario, "Sugestão da equipe");

        when(chamadoService.buscarPorId(3L)).thenReturn(melhoria);
        when(ocorrenciaRepository.findByChamadoIdOrderByCriadoEmAsc(3L)).thenReturn(List.of(ocorrencia));

        ImpactoFinanceiroResponse response = impactoFinanceiroService.calcularImpacto(3L);

        assertEquals(new BigDecimal("0.00"), response.perdaEstimadaReais());
        assertEquals(new BigDecimal("0.00"), response.custoReposicaoRef());
        assertEquals(new BigDecimal("0.00"), response.receitaProtegidaReais());
    }

    @Test
    void deveCalcularReceitaProtegidaLiquidaQuandoResolvido() throws Exception {
        Setor padaria = new Setor("Padaria", "PDV-PAD-01");
        setField(padaria, "id", 1L);
        UsuarioIntegrado usuario = new UsuarioIntegrado(
                "ERP-1001", "Ana Paula", PerfilAcesso.COLABORADOR, padaria, "token-colab-padaria");
        ChamadoAgrupado chamado = new ChamadoAgrupado(
                ModuloOperacional.LOGISTICA_INSUMOS,
                "falta_papel_filme",
                "Falta de papel filme",
                LocalDateTime.now().plusMinutes(30)
        );
        setField(chamado, "id", 4L);
        chamado.atualizarStatus(StatusChamado.RESOLVIDO);

        OcorrenciaSetor ocorrencia = new OcorrenciaSetor(chamado, padaria, usuario, "Sem estoque");
        MetricaPdvSetor metrica = new MetricaPdvSetor(
                padaria, "GERAL", new BigDecimal("1850.00"), new BigDecimal("0.3500"), new BigDecimal("120.00"));
        HistoricoStatus historico = new HistoricoStatus(
                chamado, StatusChamado.REPORTADO, StatusChamado.RESOLVIDO, 1, usuario);

        when(chamadoService.buscarPorId(4L)).thenReturn(chamado);
        when(ocorrenciaRepository.findByChamadoIdOrderByCriadoEmAsc(4L)).thenReturn(List.of(ocorrencia));
        when(metricaRepository.findBySetorIdAndFaixaHora(1L, "GERAL")).thenReturn(Optional.of(metrica));
        when(historicoStatusRepository.findFirstByChamadoIdAndStatusNovoOrderByDataHoraDesc(4L, StatusChamado.RESOLVIDO))
                .thenReturn(Optional.of(historico));

        ImpactoFinanceiroResponse response = impactoFinanceiroService.calcularImpacto(4L);

        assertEquals(new BigDecimal("647.50"), response.perdaEstimadaReais());
        assertEquals(new BigDecimal("120.00"), response.custoReposicaoRef());
        assertEquals(new BigDecimal("527.50"), response.receitaProtegidaReais());
    }
}
