package br.com.giro.operacional.security;

import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.PerfilAcesso;
import java.util.Collection;
import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

public class UsuarioAutenticado implements UserDetails {

    private final Long usuarioId;
    private final String matriculaErp;
    private final String nome;
    private final PerfilAcesso perfil;
    private final Long setorId;
    private final String setorNome;

    public UsuarioAutenticado(UsuarioIntegrado entity) {
        this.usuarioId = entity.getId();
        this.matriculaErp = entity.getMatriculaErp();
        this.nome = entity.getNome();
        this.perfil = entity.getPerfil();
        this.setorId = entity.getSetor().getId();
        this.setorNome = entity.getSetor().getNome();
    }

    public Long getUsuarioId() {
        return usuarioId;
    }

    public String getMatriculaErp() {
        return matriculaErp;
    }

    public String getNome() {
        return nome;
    }

    public PerfilAcesso getPerfil() {
        return perfil;
    }

    public Long getSetorId() {
        return setorId;
    }

    public String getSetorNome() {
        return setorNome;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + perfil.name()));
    }

    @Override
    public String getPassword() {
        return "";
    }

    @Override
    public String getUsername() {
        return matriculaErp;
    }
}
