"""Isolated no-store, uncompressed local production fixture; never deploys."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
import sys
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), partial(Handler, directory=sys.argv[2])).serve_forever()
