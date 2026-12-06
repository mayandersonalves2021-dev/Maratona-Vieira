@echo off
setlocal
chcp 65001 >nul
title Giro Operacional - Modo Avaliacao (1 Clique)

echo ====================================================================
echo   GIRO OPERACIONAL - Iniciando aplicacao completa (Front + Back)
echo   Banco embutido H2 com 7 chamados e 3 jornais de demonstracao
echo ====================================================================
echo.

set "ROOT_DIR=%~dp0"
set "API_DIR=%ROOT_DIR%giro-operacional-api"
set "JAR_FILE=%API_DIR%\target\giro-operacional-api-0.1.0-SNAPSHOT.jar"

where java >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Java 21+ nao encontrado no PATH.
    echo Para rodar sem instalar Java ou PostgreSQL, baixe o executavel pronto
    echo GiroOperacional-Windows-x64.zip na aba Releases do GitHub.
    pause
    exit /b 1
)

if exist "%JAR_FILE%" (
    echo Iniciando pacote compilado em http://localhost:8080 ...
    java -jar "%JAR_FILE%" --spring.profiles.active=demo
    goto :end
)

where mvn >nul 2>&1
if errorlevel 1 (
    echo [ERRO] Maven ^(mvn^) nao encontrado e o arquivo JAR ainda nao foi compilado.
    echo Baixe o executavel pronto GiroOperacional-Windows-x64.zip na aba Releases do GitHub
    echo ou instale Maven 3.9+ e execute este script novamente.
    pause
    exit /b 1
)

echo Compilando e iniciando backend + frontend integrados na porta 8080...
cd /d "%API_DIR%"
mvn spring-boot:run -Dspring-boot.run.profiles=demo

:end
echo.
echo Aplicacao encerrada.
pause
