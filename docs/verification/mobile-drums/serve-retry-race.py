"""Real local HTTP ordering fixture: kick #2 waits while #3 completes first."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Event, Lock
import json
import sys
from time import monotonic
from urllib.parse import urlparse, parse_qs
state={'count':0,'mode':'old-failure','release':Event(),'log':[]}
lock=Lock()
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control','no-store');super().end_headers()
    def do_GET(self):
        url=urlparse(self.path)
        if url.path=='/__reset':
            with lock:
                state.update(count=0,mode=parse_qs(url.query)['mode'][0],release=Event(),log=[])
            self.send_response(200);self.end_headers();self.wfile.write(b'ok');return
        if url.path=='/__release':
            state['release'].set();self.send_response(200);self.end_headers();self.wfile.write(b'ok');return
        if url.path=='/__state':
            self.send_response(200);self.end_headers();self.wfile.write(json.dumps({'count':state['count'],'mode':state['mode'],'log':state['log']}).encode());return
        if url.path.endswith('/audio/drums/kick.wav'):
            with lock:
                state['count']+=1;n=state['count'];mode=state['mode'];release=state['release']
                record={'request':n,'received':monotonic(),'released':False};state['log'].append(record)
            if n==2:record['released']=release.wait(120)
            broken=n==1 or (mode=='old-failure' and n==2) or (mode=='old-success' and n==3)
            record.update(settled=monotonic(),broken=broken)
            if broken:
                self.send_response(200);self.send_header('Content-Type','audio/wav');self.end_headers();self.wfile.write(b'bad');return
        super().do_GET()
ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),partial(Handler,directory=sys.argv[2])).serve_forever()
