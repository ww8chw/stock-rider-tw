#!/usr/bin/env python3
# 靜態伺服器：強制不快取，避免瀏覽器沿用舊的 ES module / JSON 造成改了看不到。
# 本機開發與 Railway 等 PaaS 共用：埠號優先吃 argv[1]，其次環境變數 PORT，最後預設 8766。
import os
import sys
from http.server import HTTPServer, SimpleHTTPRequestHandler


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    # 不送 Last-Modified，徹底關閉條件式快取（304）
    def send_header(self, key, value):
        if key.lower() == 'last-modified':
            return
        super().send_header(key, value)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get('PORT', 8766))
    HTTPServer(('', port), NoCacheHandler).serve_forever()
