package br.com.giro.operacional.domain;

import br.com.giro.operacional.domain.enums.PerfilAcesso;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "usuarios_integrados")
public class UsuarioIntegrado {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "matricula_erp", nullable = false, unique = true, length = 40)
    private String matriculaErp;

    @Column(nullable = false, length = 120)
    private String nome;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private PerfilAcesso perfil;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "setor_id", nullable = false)
    private Setor setor;

    @Column(name = "token_acesso", nullable = false, unique = true, length = 120)
    private String tokenAcesso;

    public UsuarioIntegrado(String matriculaErp, String nome, PerfilAcesso perfil, Setor setor, String tokenAcesso) {
        this.matriculaErp = matriculaErp;
        this.nome = nome;
        this.perfil = perfil;
        this.setor = setor;
        this.tokenAcesso = tokenAcesso;
    }
}
