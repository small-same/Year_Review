"""Serves the year-in-review web app locally: python run.py [--open] [--port 5630]

Every response carries a Content-Security-Policy with connect-src 'none', so the browser
refuses any network request from the page: exports are analysed in the browser and cannot
be sent anywhere, even by mistake. The server only listens on 127.0.0.1 and only serves
the static files in app/.
"""
import argparse
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

APP_DIR = Path(__file__).resolve().parent / "app"
DEFAULT_PORT = 5630
CSP = ("default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; "
       "img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; base-uri 'none'; "
       "form-action 'none'; frame-ancestors 'none'")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png"}


class Handler(BaseHTTPRequestHandler):
    server_version = "YearReview/0.1"

    def log_message(self, fmt, *args):
        pass

    def _reply(self, status, body=b"", ctype="text/plain; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        port = self.server.server_address[1]
        if (self.headers.get("Host") or "").lower() not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            return self._reply(403, b"host not allowed")
        path = unquote(urlsplit(self.path).path)
        target = (APP_DIR / (path.lstrip("/") or "index.html")).resolve()
        if APP_DIR not in target.parents or not target.is_file() or target.suffix not in TYPES:
            return self._reply(404, b"not found")
        self._reply(200, target.read_bytes(), TYPES[target.suffix])

    do_HEAD = do_GET


def make_server(port):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    return server


def main(argv=None):
    parser = argparse.ArgumentParser(description="年度回顧（只在本機執行）")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--open", action="store_true", help="啟動後自動開啟瀏覽器")
    args = parser.parse_args(argv)
    try:
        server = make_server(args.port)
    except OSError as e:
        print(f"無法使用埠號 {args.port}：{e}", flush=True)
        return 1
    url = f"http://127.0.0.1:{args.port}/"
    print(f"年度回顧：{url}（按 Ctrl+C 結束）", flush=True)
    if args.open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
