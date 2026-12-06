package br.com.giro.operacional.exception;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.mock.http.MockHttpInputMessage;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void deveRetornarHttp500ParaExcecaoInesperada() {
        ResponseEntity<Map<String, Object>> response =
                handler.handleErroInesperado(new IllegalStateException("falha inesperada"));

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(500, response.getBody().get("status"));
        assertEquals("Erro interno do servidor", response.getBody().get("erro"));
        assertEquals("Ocorreu um erro inesperado ao processar a requisição.", response.getBody().get("mensagem"));
    }

    @Test
    void devePreservarStatus4xxParaSpringErrorResponse() {
        NoResourceFoundException notFound = new NoResourceFoundException(HttpMethod.GET, "/api/inexistente");
        ResponseEntity<Map<String, Object>> resp404 = handler.handleErroInesperado(notFound);
        assertEquals(HttpStatus.NOT_FOUND, resp404.getStatusCode());
        assertEquals(404, resp404.getBody().get("status"));

        HttpRequestMethodNotSupportedException methodNotAllowed =
                new HttpRequestMethodNotSupportedException("DELETE");
        ResponseEntity<Map<String, Object>> resp405 = handler.handleErroInesperado(methodNotAllowed);
        assertEquals(HttpStatus.METHOD_NOT_ALLOWED, resp405.getStatusCode());
        assertEquals(405, resp405.getBody().get("status"));
    }

    @Test
    void deveRetornarHttp400ParaParametroOuCorpoInvalido() {
        MethodArgumentTypeMismatchException mismatch = new MethodArgumentTypeMismatchException(
                "INVALIDO", Integer.class, "nivelAtual", null, new IllegalArgumentException("bad"));
        ResponseEntity<Map<String, Object>> respParam = handler.handleTipoParametroInvalido(mismatch);
        assertEquals(HttpStatus.BAD_REQUEST, respParam.getStatusCode());
        assertEquals(400, respParam.getBody().get("status"));

        HttpMessageNotReadableException badBody = new HttpMessageNotReadableException(
                "JSON malformado", new MockHttpInputMessage(new byte[0]));
        ResponseEntity<Map<String, Object>> respBody = handler.handleCorpoInvalido(badBody);
        assertEquals(HttpStatus.BAD_REQUEST, respBody.getStatusCode());
        assertEquals(400, respBody.getBody().get("status"));
    }
}
