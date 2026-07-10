package example;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

public final class App {
    private App() {
    }

    public static void main(String[] args) throws IOException {
        int port = Integer.parseInt(System.getenv().getOrDefault("PORT", "8080"));
        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", port), 0);
        server.createContext("/healthz", new JsonHandler("/healthz", "{\"status\":\"ok\"}"));
        server.createContext(
                "/version",
                new JsonHandler("/version", "{\"runtime\":\"java\",\"version\":\"java-v1\"}"));
        server.setExecutor(null);
        server.start();
        System.out.printf("{\"event\":\"listening\",\"port\":%d}%n", port);
    }

    private static final class JsonHandler implements HttpHandler {
        private final String expectedPath;
        private final byte[] body;

        private JsonHandler(String expectedPath, String body) {
            this.expectedPath = expectedPath;
            this.body = body.getBytes(StandardCharsets.UTF_8);
        }

        @Override
        public void handle(HttpExchange exchange) throws IOException {
            if (!exchange.getRequestMethod().equals("GET")
                    || !exchange.getRequestURI().getPath().equals(expectedPath)) {
                byte[] missing = "{\"code\":\"not_found\"}".getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
                exchange.sendResponseHeaders(404, missing.length);
                exchange.getResponseBody().write(missing);
                exchange.close();
                return;
            }
            exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        }
    }
}
