package br.com.giro.operacional.service;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.HistoricoStatus;
import br.com.giro.operacional.domain.MelhoriaVoto;
import br.com.giro.operacional.domain.OcorrenciaSetor;
import br.com.giro.operacional.domain.Setor;
import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.NivelEscalonamento;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.dto.request.CriarOcorrenciaRequest;
import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.exception.RecursoNaoEncontradoException;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import br.com.giro.operacional.repository.MelhoriaVotoRepository;
import br.com.giro.operacional.repository.OcorrenciaSetorRepository;
import br.com.giro.operacional.repository.SetorRepository;
import br.com.giro.operacional.repository.UsuarioIntegradoRepository;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OcorrenciaService {

    private static final int SLA_PADRAO_MINUTOS = 30;
    private static final int SLA_SUPORTE_MINUTOS = 15;

    private final ChamadoAgrupadoRepository chamadoRepository;
    private final OcorrenciaSetorRepository ocorrenciaRepository;
    private final HistoricoStatusRepository historicoStatusRepository;
    private final MelhoriaVotoRepository melhoriaVotoRepository;
    private final SetorRepository setorRepository;
    private final UsuarioIntegradoRepository usuarioRepository;
    private final ChamadoService chamadoService;

    @Transactional
    public ChamadoAgrupadoResponse registrar(CriarOcorrenciaRequest request, Long usuarioId, Long setorId) {
        UsuarioIntegrado usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Usuário não encontrado."));
        Setor setor = setorRepository.findById(setorId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Setor não encontrado."));

        String itemNormalizado = normalizarChave(
                request.itemChave() != null && !request.itemChave().isBlank()
                        ? request.itemChave()
                        : request.titulo()
        );

        ChamadoAgrupado chamado = chamadoRepository
                .findFirstByModuloAndItemChaveAndStatusNot(request.modulo(), itemNormalizado, StatusChamado.RESOLVIDO)
                .map(existente -> {
                    existente.registrarNovaOcorrencia();
                    return chamadoRepository.save(existente);
                })
                .orElseGet(() -> criarNovoChamado(request, itemNormalizado));

        ocorrenciaRepository.save(new OcorrenciaSetor(chamado, setor, usuario, request.observacao()));
        if (request.modulo() == ModuloOperacional.MELHORIAS_CONTINUAS
                && !melhoriaVotoRepository.existsByChamadoIdAndUsuarioId(chamado.getId(), usuarioId)) {
            melhoriaVotoRepository.save(new MelhoriaVoto(chamado, usuario));
        }
        aplicarEscalonamentoPorAbrangenciaOuReincidencia(chamado);

        return chamadoService.toResponse(chamado, usuarioId);
    }

    private ChamadoAgrupado criarNovoChamado(CriarOcorrenciaRequest request, String itemNormalizado) {
        int slaMinutos = request.modulo() == ModuloOperacional.SUPORTE_OPERACIONAL
                ? SLA_SUPORTE_MINUTOS
                : SLA_PADRAO_MINUTOS;
        ChamadoAgrupado novo = new ChamadoAgrupado(
                request.modulo(),
                itemNormalizado,
                request.titulo().trim(),
                LocalDateTime.now().plusMinutes(slaMinutos)
        );
        ChamadoAgrupado salvo = chamadoRepository.save(novo);
        historicoStatusRepository.save(new HistoricoStatus(
                salvo,
                null,
                StatusChamado.REPORTADO,
                NivelEscalonamento.N1_SUPERVISOR.getCodigo(),
                null
        ));
        return salvo;
    }

    private void aplicarEscalonamentoPorAbrangenciaOuReincidencia(ChamadoAgrupado chamado) {
        long setoresDistintos = ocorrenciaRepository.countSetoresDistintosByChamadoId(chamado.getId());
        long reincidenciaSemanal = chamadoRepository.countByModuloAndItemChaveAndCriadoEmAfter(
                chamado.getModulo(),
                chamado.getItemChave(),
                LocalDateTime.now().minusDays(7)
        );

        boolean deveEscalarN2 = setoresDistintos >= 2 || reincidenciaSemanal >= 3;
        if (deveEscalarN2 && chamado.getNivelAtual() < NivelEscalonamento.N2_GERENCIA.getCodigo()) {
            chamado.escalarParaNivel(NivelEscalonamento.N2_GERENCIA.getCodigo());
            chamadoRepository.save(chamado);
            historicoStatusRepository.save(new HistoricoStatus(
                    chamado,
                    chamado.getStatus(),
                    chamado.getStatus(),
                    NivelEscalonamento.N2_GERENCIA.getCodigo(),
                    null
            ));
        }
    }

    String normalizarChave(String valor) {
        String semAcento = Normalizer.normalize(valor.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        return semAcento.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "_")
                .replaceAll("^_+|_+$", "");
    }
}
