import http.client
import sys
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import run  # noqa: E402


class StaticServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = run.make_server(0)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def get(self, path, host=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request("GET", path, headers={"Host": host or f"127.0.0.1:{self.port}"})
        res = conn.getresponse()
        body = res.read()
        conn.close()
        return res.status, dict(res.getheaders()), body

    def test_page_is_locked_offline(self):
        status, headers, body = self.get("/")
        self.assertEqual(status, 200)
        self.assertIn("connect-src 'none'", headers["Content-Security-Policy"])
        self.assertIn("年度回顧".encode(), body)
        status, headers, _ = self.get("/plugins/line.js")
        self.assertEqual(headers["Content-Type"], "text/javascript; charset=utf-8")

    def test_rejects_other_hosts_and_paths(self):
        self.assertEqual(self.get("/", host="evil.example")[0], 403)
        self.assertEqual(self.get("/../run.py")[0], 404)
        self.assertEqual(self.get("/%2e%2e/run.py")[0], 404)
        self.assertEqual(self.get("/missing.js")[0], 404)


if __name__ == "__main__":
    unittest.main()
