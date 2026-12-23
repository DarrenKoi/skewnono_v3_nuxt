"""``FtpClient.read_range`` against a real ftplib session, direct and by proxy.

A fake FTP class would replace the part that can go wrong: the client hangs up
while the server is still sending, and the control channel has to stay usable.
"""

import socket
import socketserver
import threading
from ftplib import error_perm

import pytest
from flask import Flask

from ftp_handler.core import FtpClient
from ftp_handler.proxy import FtpClient as ProxyClient
from ftp_handler.proxy import proxy_client
from ftp_handler.proxy.flask_proxy import ftp_proxy_sknn_v3

BIG = bytes(range(256)) * 4096 * 8  # 8 MB: more than socket buffers can hold


class _Handler(socketserver.StreamRequestHandler):
    def _reply(self, line):
        self.wfile.write(f"{line}\r\n".encode("latin-1"))

    def handle(self):
        srv, rest, pasv = self.server, 0, None
        srv.logins += 1
        self._reply("220 ready")
        for raw in self.rfile:
            verb, _, arg = raw.decode("latin-1").strip().partition(" ")
            if verb != "RETR":
                rest = 0  # a strict server: REST counts for the next command only
            if verb == "PASV":
                pasv = socket.create_server(("127.0.0.1", 0))
                port = pasv.getsockname()[1]
                self._reply(f"227 ok (127,0,0,1,{port >> 8},{port & 255})")
            elif verb == "REST":
                if srv.rest == "ignored":
                    self._reply("200 whatever")
                    continue
                if not srv.rest:
                    self._reply("502 REST not implemented")
                    continue
                rest = int(arg)
                self._reply("350 restarting")
            elif verb == "RETR":
                conn, _ = pasv.accept()
                pasv.close()
                with conn:
                    if arg not in srv.files:
                        self._reply("550 no such file")
                        continue
                    self._reply("150 opening")
                    try:
                        for at in range(rest, len(srv.files[arg]), 65536):
                            conn.sendall(srv.files[arg][at : at + 65536])
                            srv.sent += 65536
                        done = "226 done"
                    except OSError:
                        done = "426 aborted"
                self._reply(done)
                if done[0] == "4" and srv.extra_reply:
                    self._reply("226 abort acknowledged")
            else:
                self._reply({"USER": "331 pw", "PASS": "230 in"}.get(verb, "200 ok"))


@pytest.fixture
def server():
    class Server(socketserver.ThreadingTCPServer):
        allow_reuse_address = daemon_threads = True

    with Server(("127.0.0.1", 0), _Handler) as srv:
        srv.files, srv.rest, srv.extra_reply = {"/big": BIG}, True, False
        srv.sent = srv.logins = 0
        thread = threading.Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        yield srv
        srv.shutdown()


@pytest.fixture(params=["direct", "proxy"])
def ftp(request, server, monkeypatch):
    args = dict(host="127.0.0.1", port=server.server_address[1], user="u", password="p", timeout=5.0)
    if request.param == "proxy":
        app = Flask(__name__)
        app.register_blueprint(ftp_proxy_sknn_v3)

        class Response:
            def __init__(self, r):
                self.status_code, self._r = r.status_code, r

            def json(self):
                return self._r.get_json()

            def iter_content(self, size):
                return (self._r.data[i : i + size] for i in range(0, len(self._r.data), size))

            def close(self):
                pass

        def post(url, json, headers, timeout, stream):
            return Response(app.test_client().post(url.split("/", 3)[-1], json=json, headers=headers))

        monkeypatch.delenv("FTP_PROXY_TOKEN", raising=False)
        monkeypatch.setattr(proxy_client.requests, "post", post)
        client = ProxyClient(**args)
    else:
        client = FtpClient(**args)
    with client:
        yield client


@pytest.mark.parametrize("extra_reply", [False, True])
def test_each_range_is_exact_and_the_rest_is_not_transferred(ftp, server, extra_reply):
    server.extra_reply = extra_reply  # some servers answer a hang-up twice
    for offset in (0, 1_000_003, 5, 7_000_000):
        assert ftp.read_range("/big", offset, 1000) == BIG[offset : offset + 1000]
    assert server.sent < len(BIG) * 3, "the server sent whole files"


def test_a_range_past_the_end_comes_back_short(ftp):
    assert ftp.read_range("/big", len(BIG) - 10, 1000) == BIG[-10:]


def test_a_missing_file_is_a_550(ftp):
    with pytest.raises(error_perm, match="^550"):
        ftp.read_range("/none", 0, 10)
    assert ftp.read_range("/big", 0, 4) == BIG[:4], "still usable"


def test_a_server_without_rest_is_refused_not_read_whole(ftp, server):
    server.rest = False
    with pytest.raises(error_perm, match="^502"):
        ftp.read_range("/big", 100, 10)
    assert server.sent == 0


def test_an_answer_to_rest_other_than_350_is_not_trusted(ftp, server):
    server.rest = "ignored"
    with pytest.raises(Exception, match="200 whatever"):
        ftp.read_range("/big", 100, 10)
    assert server.sent == 0


@pytest.mark.parametrize("extra_reply", [False, True])
def test_the_direct_client_keeps_one_login(server, extra_reply):
    server.extra_reply = extra_reply
    with FtpClient(host="127.0.0.1", port=server.server_address[1], user="u", password="p") as ftp:
        for offset in range(0, 50_000, 5000):
            ftp.read_range("/big", offset, 100)
    assert server.logins == 1
