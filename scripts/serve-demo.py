#!/usr/bin/env python3
"""Serve the static HopLane export on loopback only, with safe SPA navigation."""
import argparse
import mimetypes
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
mimetypes.add_type("application/javascript", ".mjs")
def main():
    p=argparse.ArgumentParser(description="Run the HopLane synthetic web demo locally")
    p.add_argument("--root",default="dist",help="Path to a completed web export")
    p.add_argument("--port",type=int,default=8765)
    args=p.parse_args()
    root=Path(args.root).resolve()
    if not (root/"index.html").is_file():
        raise SystemExit("No completed web export found. Run npm run build:web or extract the demo ZIP first.")
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*a,**kw): super().__init__(*a,directory=str(root),**kw)
        def do_GET(self):
            url=urlsplit(self.path)
            relative=unquote(url.path).lstrip("/")
            target=(root/relative).resolve()
            if not target.is_relative_to(root):
                return self.send_error(403,"Path outside export")
            if (target==root or not target.exists()) and not Path(relative).suffix:
                # Browser routes fall back to the SPA; missing static assets/API do not.
                if relative=="api" or relative.startswith("api/"):
                    return self.send_error(404)
                self.path="/index.html"
            return super().do_GET()
        def list_directory(self,path): return self.send_error(403,"Directory listing disabled")
        def end_headers(self):
            if self.path.startswith("/hoplane-sw.js") or self.path.startswith("/index.html"):
                self.send_header("Cache-Control","no-cache")
            super().end_headers()
    with ThreadingHTTPServer(("127.0.0.1",args.port),Handler) as server:
        print(f"HopLane local demo: http://127.0.0.1:{args.port}/",flush=True)
        print("Synthetic data only. Keep this terminal open. Ctrl+C to stop.",flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
if __name__=="__main__": main()
