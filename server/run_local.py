import argparse
import json
import threading
import time
from urllib.request import urlopen
import webbrowser
import uvicorn

parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, required=True)
parser.add_argument('--no-browser', action='store_true')
args = parser.parse_args()
url = f'http://localhost:{args.port}'

# Double-clicking again opens the running app instead of starting a duplicate.
try:
    with urlopen(url + '/api/health', timeout=2) as response:
        if response.status == 200:
            if json.load(response).get('app_variant') != 'final-integrated':
                raise SystemExit('Port is used by another app. Stop that app first: ' + url)
            print('Already running: ' + url)
            if not args.no_browser:
                webbrowser.open(url)
            raise SystemExit(0)
except (OSError, TimeoutError):
    pass

def open_when_ready():
    for _ in range(60):
        try:
            with urlopen(url + '/api/health', timeout=1) as response:
                if response.status == 200:
                    webbrowser.open(url)
                    return
        except Exception:
            time.sleep(0.5)

if not args.no_browser:
    threading.Thread(target=open_when_ready, daemon=True).start()
uvicorn.run('server.app.main:app', host='127.0.0.1', port=args.port)
