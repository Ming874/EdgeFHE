"""EdgeFHE live demo page: one page on 127.0.0.1 with the data-flow animation (where the data of each form is right
now: owner screen -> KV260 ARM -> FPGA -> network -> cloud -> back, at a pace a person can follow) on top and the
cloud evidence figures of the evidence console below.

It reads two live sources and never anything else:
  * the board gateway's event stream (normally through the owner bridge, http://127.0.0.1:8780/api/v1/events);
    only envelopes of class "public" are forwarded to the page, so answers, scores and levels never reach it;
  * the cloud evidence console (http://127.0.0.1:8765/api/v1/state and /events): TCP/TLS sessions, record sizes,
    the decode after the key log, the server response and the energy probe. The console's own page code
    (console.js, console.css from demo/console/web) is served here too; its /api/v1/state, /api/v1/events,
    /evidence/report.html and the two operations POST /api/v1/seal and /api/v1/verify are relayed to the console
    unchanged, after the same Host, Origin, header and body checks the console itself applies.

usage: python -B demo/flow/flow_server.py [--listen 127.0.0.1:8790] [--owner http://127.0.0.1:8780]
                                          [--cloud http://127.0.0.1:8765]
Open http://127.0.0.1:8790/ (add ?demo=1 for a scripted flow animation without any hardware; the evidence figures
still come from the console). Standard library only."""
import argparse, http.client, json, os, socket, sys, threading, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
CONSOLE_WEB = os.path.join(os.path.dirname(HERE), "console", "web")
STATIC = {"index.html": (HERE, "text/html; charset=utf-8"), "flow.js": (HERE, "text/javascript; charset=utf-8"),
          "flow.css": (HERE, "text/css; charset=utf-8"),
          "page.js": (HERE, "text/javascript; charset=utf-8"),
          "console.js": (CONSOLE_WEB, "text/javascript; charset=utf-8"),
          "console.css": (CONSOLE_WEB, "text/css; charset=utf-8")}
CONSOLE_HEADER = "X-EdgeFHE-Console"
CONSOLE_OPS = ("/api/v1/seal", "/api/v1/verify")
MAX_BODY = 1024             # same limit as the console
CSP = ("default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; "
       "font-src 'self'")
LIVE_AFTER_S = 2.5          # no backlog data for this long: the stream is live


class JournalRelay:
    """Public gateway events straight from the board's journal over the serial console, for the setup where the owner
    screen runs on the KV260 desktop (no owner bridge on this PC). The gateway writes only public events to the
    journal (`EVT <envelope>` lines), so nothing private can arrive here. Needs KV_PW in the environment."""

    def __init__(self, port):
        sys.path.insert(0, os.path.join(os.path.dirname(HERE), "..", "energy_probe", "kv260"))
        self.port = port
        self.events = []                  # (seq, obj)
        self.cond = threading.Condition()
        self.state = "connecting"
        threading.Thread(target=self.run, daemon=True).start()

    def run(self):
        from kv_console import KV            # noqa: E402  (repo tool, imported lazily)
        import time
        while True:
            kv = None
            try:
                kv = KV(self.port)
                kv.login("ubuntu", os.environ["KV_PW"])
                kv.s.reset_input_buffer()
                kv.s.write(b"journalctl -u edgefhe-demo -f -n 0 -o cat --no-pager\r\n")
                self.state = "up"
                print("FLOW_JOURNAL_RELAY_UP port=%s" % self.port, flush=True)
                buf = ""
                while True:
                    buf += kv.s.read(4096).decode("utf-8", "replace")
                    while "\n" in buf:
                        line, buf = buf.split("\n", 1)
                        line = line.strip("\r ")
                        i = line.find("EVT {")
                        if i < 0:
                            continue
                        try:
                            obj = json.loads(line[i + 4:])
                        except ValueError:
                            continue
                        if isinstance(obj, dict) and obj.get("class") == "public":
                            with self.cond:
                                self.events.append((len(self.events) + 1, obj))
                                self.cond.notify_all()
            except Exception as e:           # serial unplugged, login failed: retry
                self.state = "down"
                print("FLOW_JOURNAL_RELAY_DOWN %s" % type(e).__name__, flush=True)
                try:
                    if kv is not None:
                        kv.s.close()
                except Exception:
                    pass
                time.sleep(5)

    def after(self, seq, timeout):
        with self.cond:
            if len(self.events) <= seq:
                self.cond.wait(timeout)
            return self.events[seq:]


def upstream(base):
    u = urllib.parse.urlsplit(base)
    if u.scheme != "http" or u.hostname not in ("127.0.0.1", "localhost"):
        raise SystemExit("FLOW_UPSTREAM_REFUSED %s (only http://127.0.0.1:PORT)" % base)
    return u.hostname, u.port or 80


class Handler(BaseHTTPRequestHandler):
    server_version = "EdgeFHE-flow"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    def _host_ok(self):
        host = (self.headers.get("Host") or "").strip().lower()
        port = self.server.server_port
        return host in ("127.0.0.1:%d" % port, "localhost:%d" % port)

    def _send(self, code, body, ctype):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code, obj):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def do_GET(self):
        if not self._host_ok():
            return self._json(403, {"code": "HOST"})
        path, _, query = self.path.partition("?")
        if path in ("/", "/index.html"):
            path = "/index.html"
        name = path.lstrip("/")
        if name in STATIC:
            folder, ctype = STATIC[name]
            with open(os.path.join(folder, name), "rb") as f:
                return self._send(200, f.read(), ctype)
        if path == "/api/config":
            return self._json(200, {"owner": bool(self.server.owner or self.server.journal),
                                    "cloud": bool(self.server.cloud)})
        if path == "/api/owner/events" and self.server.journal:
            return self._journal_sse(query)
        if path == "/api/cloud/state":
            return self._get_json(self.server.cloud, "/api/v1/state")
        if path == "/api/owner/status":
            return self._get_json(self.server.owner, "/api/v1/status")
        if path == "/api/cloud/events":
            return self._sse(self.server.cloud, "/api/v1/events", query, public_only=False)
        if path == "/api/owner/events":
            return self._sse(self.server.owner, "/api/v1/events", query, public_only=True)
        # the evidence console's own page code, relayed unchanged
        if path == "/api/v1/state":
            return self._get_json(self.server.cloud, "/api/v1/state")
        if path == "/api/v1/events":
            return self._relay_sse(self.server.cloud, "/api/v1/events", query)
        if path == "/evidence/report.html":
            return self._relay_get(self.server.cloud, path)
        return self._json(404, {"code": "NOT_FOUND"})

    def do_POST(self):
        """Seal and Verify of the evidence console. The body is read first (an unread body resets the connection on
        Windows); then the same screening as the console: Host, a same-origin (or absent) Origin, X-EdgeFHE-Console: 1,
        application/json, at most MAX_BODY bytes. The console screens the relayed request again."""
        try:
            n = int(self.headers.get("Content-Length", ""))
        except ValueError:
            n = -1
        body = self.rfile.read(n) if 0 <= n <= MAX_BODY else None
        if body is None:
            self.close_connection = True
        if not self._host_ok():
            return self._json(403, {"code": "HOST"})
        port = self.server.server_port
        origins = self.headers.get_all("Origin") or []
        if len(origins) > 1 or (origins and origins[0].strip().lower() not in
                                ("http://127.0.0.1:%d" % port, "http://localhost:%d" % port)):
            return self._json(403, {"code": "ORIGIN", "message": "Only requests from this page itself are accepted."})
        path = self.path.partition("?")[0]
        if path not in CONSOLE_OPS:
            return self._json(404, {"code": "NOT_FOUND"})
        if (self.headers.get(CONSOLE_HEADER) or "").strip() != "1":
            return self._json(403, {"code": "CONSOLE_HEADER", "message": "Operator requests must carry the %s: 1 header." % CONSOLE_HEADER})
        if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
            return self._json(403, {"code": "CONTENT_TYPE", "message": "Operator requests must use application/json."})
        if body is None:
            return self._json(403, {"code": "BODY", "message": "Operator requests must state a Content-Length of at most %d bytes." % MAX_BODY})
        up = self.server.cloud
        if not up:
            return self._json(503, {"code": "NO_UPSTREAM"})
        try:
            c = http.client.HTTPConnection(up[0], up[1], timeout=30)
            c.request("POST", path, body=body, headers={"Host": "%s:%d" % up, "Content-Type": "application/json",
                                                        CONSOLE_HEADER: "1", "Accept": "application/json"})
            r = c.getresponse()
            data = r.read()
            c.close()
            return self._send(r.status, data, "application/json; charset=utf-8")
        except (OSError, http.client.HTTPException) as e:
            return self._json(502, {"code": "UPSTREAM", "message": type(e).__name__})

    def _relay_get(self, up, path):
        """A document of the console (report.html) with the console's own type and Content-Security-Policy."""
        if not up:
            return self._json(503, {"code": "NO_UPSTREAM"})
        try:
            c = http.client.HTTPConnection(up[0], up[1], timeout=10)
            c.request("GET", path, headers={"Host": "%s:%d" % up})
            r = c.getresponse()
            body = r.read()
            ctype, csp = r.getheader("Content-Type") or "text/plain; charset=utf-8", r.getheader("Content-Security-Policy")
            c.close()
        except (OSError, http.client.HTTPException) as e:
            return self._json(502, {"code": "UPSTREAM", "message": type(e).__name__})
        self.send_response(r.status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Security-Policy", csp or CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _relay_sse(self, up, path, query):
        """The console's event stream byte for byte, so the console page keeps its sequence numbers and resyncs. The
        console sends a heartbeat every 2 s; 30 s of silence means it is gone. A reconnect's Last-Event-ID is kept."""
        if not up:
            return self._json(503, {"code": "NO_UPSTREAM"})

        def num(v):
            try:
                return max(0, int(v))
            except (TypeError, ValueError):
                return 0
        since = max(num(urllib.parse.parse_qs(query).get("since", ["0"])[0]), num(self.headers.get("Last-Event-ID")))
        try:
            c = http.client.HTTPConnection(up[0], up[1], timeout=30)
            c.request("GET", "%s?since=%d" % (path, since), headers={"Host": "%s:%d" % up, "Accept": "text/event-stream"})
            r = c.getresponse()
            if r.status != 200:
                body = r.read()
                c.close()
                return self._send(r.status, body, "application/json; charset=utf-8")
        except (OSError, http.client.HTTPException) as e:
            return self._json(502, {"code": "UPSTREAM", "message": type(e).__name__})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            while True:
                line = r.fp.readline()
                if not line:
                    break
                self.wfile.write(line)
                if line in (b"\n", b"\r\n"):          # end of an event or a heartbeat
                    self.wfile.flush()
        except (OSError, http.client.HTTPException):
            pass
        finally:
            try:
                c.close()
            except OSError:
                pass

    def _get_json(self, up, path):
        if not up:
            return self._json(503, {"code": "NO_UPSTREAM"})
        try:
            c = http.client.HTTPConnection(up[0], up[1], timeout=8)
            c.request("GET", path, headers={"Host": "%s:%d" % up, "Accept": "application/json"})
            r = c.getresponse()
            body = r.read()
            c.close()
            if up == self.server.owner:          # the status is public, but strip anything unexpected
                obj = json.loads(body.decode("utf-8"))
                body = json.dumps({k: obj.get(k) for k in ("busy", "run", "default_backend", "backends", "model",
                                                            "cloud", "rehearsal", "retain_private")},
                                  ensure_ascii=False).encode("utf-8")
            return self._send(r.status, body, "application/json; charset=utf-8")
        except (OSError, ValueError, http.client.HTTPException) as e:
            return self._json(502, {"code": "UPSTREAM", "message": type(e).__name__})

    def _journal_sse(self, query):
        relay = self.server.journal
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            seq = len(relay.events)          # live only: earlier forms are not replayed
            self.wfile.write(b"retry: 3000\n\ndata: {\"type\": \"flow.live\"}\n\n")
            self.wfile.flush()
            while True:
                new = relay.after(seq, 2.0)
                if new:
                    for s, obj in new:
                        self.wfile.write(("id: %d\ndata: %s\n\n" % (s, json.dumps(obj, ensure_ascii=False))).encode("utf-8"))
                    seq = new[-1][0]
                else:
                    self.wfile.write(b": keepalive\n\n")
                self.wfile.flush()
        except OSError:
            pass

    def _sse(self, up, path, query, public_only):
        if not up:
            return self._json(503, {"code": "NO_UPSTREAM"})
        q = urllib.parse.parse_qs(query)
        since = q.get("since", ["0"])[0]
        try:
            since = str(max(0, int(since)))
        except ValueError:
            since = "0"
        try:
            c = http.client.HTTPConnection(up[0], up[1], timeout=LIVE_AFTER_S)
            c.request("GET", "%s?since=%s" % (path, since),
                      headers={"Host": "%s:%d" % up, "Accept": "text/event-stream"})
            r = c.getresponse()
            if r.status != 200:
                return self._json(502, {"code": "UPSTREAM_STATUS", "status": r.status})
        except (OSError, http.client.HTTPException) as e:
            return self._json(502, {"code": "UPSTREAM", "message": type(e).__name__})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        live = False
        out = self.wfile

        def emit(obj, eid=None):
            text = ("id: %s\n" % eid if eid else "") + "data: %s\n\n" % json.dumps(obj, ensure_ascii=False)
            out.write(text.encode("utf-8"))
            out.flush()

        block_id, block_data = None, []
        try:
            out.write(b"retry: 3000\n\n")
            out.flush()
            while True:
                try:
                    raw = r.fp.readline()
                except socket.timeout:
                    if not live:                       # the backlog is over: from now on events are live
                        live = True
                        emit({"type": "flow.live"})
                    else:
                        out.write(b": keepalive\n\n")
                        out.flush()
                    continue
                if not raw:
                    break
                line = raw.decode("utf-8", "replace").rstrip("\r\n")
                if line.startswith(":"):
                    if not live:
                        live = True
                        emit({"type": "flow.live"})
                    else:                              # pass the upstream heartbeat on: writing to a page that has
                        out.write(b": keepalive\n\n")  # gone raises here, which closes the upstream stream (the
                        out.flush()                    # console allows 8 at a time)
                    continue
                if line.startswith("id:"):
                    block_id = line[3:].strip()
                elif line.startswith("data:"):
                    block_data.append(line[5:].lstrip())
                elif line == "":
                    if block_data:
                        try:
                            obj = json.loads("\n".join(block_data))
                        except ValueError:
                            obj = None
                        if isinstance(obj, dict) and (not public_only or obj.get("class") == "public"):
                            emit(obj, block_id)
                    block_id, block_data = None, []
        except (OSError, http.client.HTTPException):
            pass
        finally:
            try:
                c.close()
            except OSError:
                pass


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--listen", default="127.0.0.1:8790")
    ap.add_argument("--owner", default="http://127.0.0.1:8780", help="board gateway API (owner bridge); '' to disable")
    ap.add_argument("--cloud", default="http://127.0.0.1:8765", help="evidence console; '' to disable")
    ap.add_argument("--board-journal", default="", metavar="COMn",
                    help="read the gateway's public events from the board journal over this serial console "
                         "(owner screen on the KV260 desktop); replaces --owner; needs KV_PW")
    a = ap.parse_args()
    if a.board_journal:
        a.owner = ""
    host, _, port = a.listen.rpartition(":")
    if host not in ("127.0.0.1", "localhost"):
        raise SystemExit("FLOW_LISTEN_REFUSED %s (127.0.0.1 only)" % a.listen)
    srv = ThreadingHTTPServer((host, int(port)), Handler)
    srv.daemon_threads = True
    srv.owner = upstream(a.owner) if a.owner else None
    srv.cloud = upstream(a.cloud) if a.cloud else None
    srv.journal = JournalRelay(a.board_journal) if a.board_journal else None
    print("FLOW_VIEW_READY http://%s:%s/  owner=%s cloud=%s" % (
        host, port, ("journal:" + a.board_journal) if a.board_journal else (a.owner or "-"), a.cloud or "-"), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()
