package br.com.giro.operacional.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import br.com.giro.operacional.repository.MelhoriaVotoRepository;
import br.com.giro.operacional.repository.OcorrenciaSetorRepository;
import br.com.giro.operacional.repository.UsuarioIntegradoRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ChamadoServiceTest {

    @Mock
    private ChamadoAgrupadoRepository chamadoRepository;

    @Mock
    private OcorrenciaSetorRepository ocorrenciaRepository;

    @Mock
    private HistoricoStatusRepository historicoStatusRepository;

    @Mock
    private MelhoriaVotoRepository melhoriaVotoRepository;

    @Mock
    private UsuarioIntegradoRepository usuarioRepository;

    @InjectMocks
    private ChamadoService chamadoService;

    @Test
    void devePassarSetorNuloQuandoFiltroVazioOuEmBranco() {
        when(chamadoRepository.buscarComFiltros(isNull(), isNull(), isNull(), isNull(), isNull()))
                .thenReturn(List.of());

        assertEquals(0, chamadoService.listar(null, null, null, null, null, 1L).size());
        assertEquals(0, chamadoService.listar(null, null, null, null, "   ", 1L).size());

        verify(chamadoRepository, org.mockito.Mockito.times(2))
                .buscarComFiltros(isNull(), isNull(), isNull(), isNull(), isNull());
    }

    @Test
    void deveNormalizarSetorParaMinusculasComTrim() {
        when(chamadoRepository.buscarComFiltros(
                eq(ModuloOperacional.LOGISTICA_INSUMOS),
                eq(StatusChamado.REPORTADO),
                eq(2),
                isNull(),
                eq("açougue")))
                .thenReturn(List.of());

        assertEquals(
                0,
                chamadoService.listar(
                        ModuloOperacional.LOGISTICA_INSUMOS,
                        StatusChamado.REPORTADO,
                        2,
                        null,
                        "  Açougue  ",
                        1L
                ).size()
        );

        verify(chamadoRepository).buscarComFiltros(
                ModuloOperacional.LOGISTICA_INSUMOS,
                StatusChamado.REPORTADO,
                2,
                null,
                "açougue"
        );
    }
}
