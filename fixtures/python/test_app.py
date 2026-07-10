import json
import threading
import unittest
import urllib.error
import urllib.request

from app import create_server


class FixtureTest(unittest.TestCase):
    def setUp(self) -> None:
        self.server = create_server("127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def read_json(self, path: str) -> tuple[int, dict[str, str]]:
        with urllib.request.urlopen(f"{self.base_url}{path}") as response:
            return response.status, json.load(response)

    def test_health_and_version(self) -> None:
        self.assertEqual(self.read_json("/healthz"), (200, {"status": "ok"}))
        self.assertEqual(
            self.read_json("/version"),
            (200, {"runtime": "python", "version": "python-v1"}),
        )

    def test_unknown_path(self) -> None:
        with self.assertRaises(urllib.error.HTTPError) as context:
            urllib.request.urlopen(f"{self.base_url}/unknown")
        self.assertEqual(context.exception.code, 404)
        context.exception.close()


if __name__ == "__main__":
    unittest.main()
