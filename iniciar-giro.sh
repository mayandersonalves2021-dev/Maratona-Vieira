#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="${ROOT_DIR}/giro-operacional-api"
JAR_FILE="${API_DIR}/target/giro-operacional-api-0.1.0-SNAPSHOT.jar"

echo "===================================================================="
echo "  GIRO OPERACIONAL - Modo Avaliação (1 Clique)"
echo "  Front + Back + Banco H2 embutido em http://localhost:8080"
echo "===================================================================="
echo

if ! command -v java >/dev/null 2>&1; then
  echo "[ERRO] Java 21+ não encontrado no PATH."
  echo "Instale o Java 21+ ou utilize o executável Windows disponível na aba Releases do GitHub."
  exit 1
fi

if [[ -f "${JAR_FILE}" ]]; then
  echo "Iniciando pacote compilado em http://localhost:8080 ..."
  exec java -jar "${JAR_FILE}" --spring.profiles.active=demo
fi

if ! command -v mvn >/dev/null 2>&1; then
  echo "[ERRO] Maven (mvn) não encontrado e o JAR ainda não foi compilado."
  echo "Instale o Maven 3.9+ e execute ./iniciar-giro.sh novamente."
  exit 1
fi

echo "Compilando e iniciando backend + frontend integrados na porta 8080..."
cd "${API_DIR}"
exec mvn spring-boot:run -Dspring-boot.run.profiles=demo
