package br.com.giro.operacional.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.Setor;
import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.NivelEscalonamento;
import br.com.giro.operacional.domain.enums.PerfilAcesso;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.dto.request.CriarOcorrenciaRequest;
import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.dto.response.SetorContagemResponse;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import br.com.giro.operacional.repository.OcorrenciaSetorRepository;
import br.com.giro.operacional.repository.SetorRepository;
import br.com.giro.operacional.repository.UsuarioIntegradoRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class OcorrenciaServiceTest {

    @Mock
    private ChamadoAgrupadoRepository chamadoRepository;

    @Mock
    private OcorrenciaSetorRepository ocorrenciaRepository;

    @Mock
    private HistoricoStatusRepository historicoStatusRepository;

    @Mock
    private SetorRepository setorRepository;

    @Mock
    private UsuarioIntegradoRepository usuarioRepository;

    @Mock
    private ChamadoService chamadoService;

    @InjectMocks
    private OcorrenciaService ocorrenciaService;

    @Test
    void deveAgruparOcorrenciaDeSegundoSetorEEscalarParaNivel2() {
        Setor frios = new Setor("Frios", "PDV-FRI-02");
        UsuarioIntegrado usuario = new UsuarioIntegrado(
                "ERP-1002", "Carlos Silva", PerfilAcesso.COLABORADOR, frios, "token-colab-frios");

        ChamadoAgrupado chamadoExistente = new ChamadoAgrupado(
                ModuloOperacional.LOGISTICA_INSUMOS,
                "falta_tigela_descartavel",
                "Falta de tigela descartável",
                LocalDateTime.now().plusMinutes(30)
        );

        CriarOcorrenciaRequest request = new CriarOcorrenciaRequest(
                ModuloOperacional.LOGISTICA_INSUMOS,
                "falta_tigela_descartavel",
                "Falta de tigela descartável",
                "Balcão de frios também sem tigelas"
        );

        ChamadoAgrupadoResponse esperado = new ChamadoAgrupadoResponse(
                1L,
                ModuloOperacional.LOGISTICA_INSUMOS,
                "falta_tigela_descartavel",
                "Falta de tigela descartável",
                StatusChamado.REPORTADO,
                2,
                true,
                2,
                25L,
                List.of(new SetorContagemResponse("Padaria", 1L), new SetorContagemResponse("Frios", 1L)),
                List.of("Balcão de frios também sem tigelas"),
                chamadoExistente.getCriadoEm(),
                chamadoExistente.getSlaLimiteEm(),
                false
        );

        when(usuarioRepository.findById(2L)).thenReturn(Optional.of(usuario));
        when(setorRepository.findById(2L)).thenReturn(Optional.of(frios));
        when(chamadoRepository.findFirstByModuloAndItemChaveAndStatusNot(
                ModuloOperacional.LOGISTICA_INSUMOS, "falta_tigela_descartavel", StatusChamado.RESOLVIDO))
                .thenReturn(Optional.of(chamadoExistente));
        when(chamadoRepository.save(any(ChamadoAgrupado.class))).thenReturn(chamadoExistente);
        when(ocorrenciaRepository.countSetoresDistintosByChamadoId(any())).thenReturn(2L);
        when(chamadoRepository.countByModuloAndItemChaveAndCriadoEmAfter(any(), any(), any())).thenReturn(1L);
        when(chamadoService.toResponse(chamadoExistente, 2L)).thenReturn(esperado);

        ChamadoAgrupadoResponse response = ocorrenciaService.registrar(request, 2L, 2L);

        assertEquals(2, chamadoExistente.getTotalOcorrencias());
        assertEquals(NivelEscalonamento.N2_GERENCIA.getCodigo(), chamadoExistente.getNivelAtual());
        assertEquals(2, response.totalOcorrencias());
        verify(ocorrenciaRepository).save(any());
    }

    @Test
    void deveNormalizarItemChaveSemAcentosEEspacos() {
        String chave = ocorrenciaService.normalizarChave("  Falta de Tigela Descartável!  ");
        assertEquals("falta_de_tigela_descartavel", chave);
    }
}
