"""A static file server that sends the cross-origin isolation headers
_headers gives /right-of-way/ on Cloudflare Pages, for browser checks.
Usage: python3 scripts/serve-isolated.py 4184"""
import http.server
import sys


class Isolated(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()


http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1] if len(sys.argv) > 1 else 4184)), Isolated).serve_forever()
