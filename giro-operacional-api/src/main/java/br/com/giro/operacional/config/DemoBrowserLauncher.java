package br.com.giro.operacional.config;

import java.awt.Desktop;
import java.net.URI;
import java.util.Locale;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Exibe instruções amigáveis no console e abre o navegador padrão automaticamente
 * quando o aplicativo é iniciado no modo autônomo {@code demo}.
 */
@Slf4j
@Component
@Profile("demo")
public class DemoBrowserLauncher {

    @Value("${server.port:8080}")
    private int serverPort;

    @Value("${app.demo.open-browser:true}")
    private boolean openBrowser;

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        String url = "http://localhost:" + serverPort + "/";

        System.out.println();
        System.out.println("====================================================================");
        System.out.println("  GIRO OPERACIONAL - MODO AVALIACAO (1 CLIQUE)");
        System.out.println("  Acesse no navegador: " + url);
        System.out.println("  Swagger da API:      " + url + "swagger-ui.html");
        System.out.println("  Mantenha esta janela aberta enquanto usa. Feche para encerrar.");
        System.out.println("====================================================================");
        System.out.println();

        if (!openBrowser) {
            return;
        }

        try {
            if (!java.awt.GraphicsEnvironment.isHeadless()
                    && Desktop.isDesktopSupported()
                    && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
                Desktop.getDesktop().browse(URI.create(url));
                return;
            }
            openViaOsCommand(url);
        } catch (Exception ex) {
            log.info("Não foi possível abrir o navegador automaticamente ({}). Acesse manualmente: {}", ex.getMessage(), url);
        }
    }

    private void openViaOsCommand(String url) throws Exception {
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        if (os.contains("win")) {
            new ProcessBuilder("rundll32", "url.dll,FileProtocolHandler", url).start();
        } else if (os.contains("mac")) {
            new ProcessBuilder("open", url).start();
        } else {
            new ProcessBuilder("xdg-open", url).start();
        }
    }
}
