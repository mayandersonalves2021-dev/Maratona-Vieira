package br.com.giro.operacional.service;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.MelhoriaVoto;
import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.exception.RecursoNaoEncontradoException;
import br.com.giro.operacional.exception.RegraNegocioException;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.MelhoriaVotoRepository;
import br.com.giro.operacional.repository.UsuarioIntegradoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class MelhoriaService {

    private final ChamadoAgrupadoRepository chamadoRepository;
    private final MelhoriaVotoRepository melhoriaVotoRepository;
    private final UsuarioIntegradoRepository usuarioRepository;
    private final ChamadoService chamadoService;

    @Transactional
    public ChamadoAgrupadoResponse apoiar(Long chamadoId, Long usuarioId) {
        ChamadoAgrupado chamado = chamadoService.buscarPorId(chamadoId);
        if (chamado.getModulo() != ModuloOperacional.MELHORIAS_CONTINUAS) {
            throw new RegraNegocioException("Apenas chamados de Melhorias Contínuas podem receber apoio.");
        }
        if (chamado.getStatus() == StatusChamado.RESOLVIDO) {
            throw new RegraNegocioException("Não é possível apoiar uma melhoria já resolvida.");
        }
        if (melhoriaVotoRepository.existsByChamadoIdAndUsuarioId(chamadoId, usuarioId)) {
            throw new RegraNegocioException("Colaborador já registrou apoio para esta melhoria.");
        }

        UsuarioIntegrado usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Usuário não encontrado."));

        melhoriaVotoRepository.save(new MelhoriaVoto(chamado, usuario));
        chamado.registrarNovaOcorrencia();
        chamadoRepository.save(chamado);

        return chamadoService.toResponse(chamado, usuarioId);
    }
}
