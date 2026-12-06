package br.com.giro.operacional.domain.enums;

public enum NivelEscalonamento {
    N1_SUPERVISOR(1),
    N2_GERENCIA(2),
    N3_DIRETORIA(3);

    private final int codigo;

    NivelEscalonamento(int codigo) {
        this.codigo = codigo;
    }

    public int getCodigo() {
        return codigo;
    }

    public static NivelEscalonamento fromCodigo(int codigo) {
        for (NivelEscalonamento nivel : values()) {
            if (nivel.codigo == codigo) {
                return nivel;
            }
        }
        throw new IllegalArgumentException("Código de nível de escalonamento inválido: " + codigo);
    }
}
