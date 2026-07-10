#!/usr/bin/env python3
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Optional


class Handler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.path == "/healthz":
            self.send_json(200, {"status": "ok"})
        elif self.path == "/version":
            self.send_json(200, {"runtime": "python", "version": "python-v1"})
        else:
            self.send_json(404, {"code": "not_found"})

    def send_json(self, status: int, payload: dict[str, str]) -> None:
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: object) -> None:
        return


def create_server(host: str = "0.0.0.0", port: Optional[int] = None) -> ThreadingHTTPServer:
    selected_port = int(os.environ.get("PORT", "8080")) if port is None else port
    return ThreadingHTTPServer((host, selected_port), Handler)


def main() -> None:
    server = create_server()
    print(json.dumps({"event": "listening", "port": server.server_port}), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
