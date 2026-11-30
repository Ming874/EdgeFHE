"""Minimal KV260 serial-console driver (login, run command, logout).

Every command is framed by its own begin and end markers, printed with printf so that the echoed command line can
never match them: output of an earlier command that arrives late (after a timeout, or from a program still in the
foreground) is never taken for the output of a later one. A timeout does not send Ctrl+C, because the program in the
foreground may be one that must not be interrupted; later commands then time out instead of reading wrong output."""
import itertools, os, re, shlex, time, serial

_seq = itertools.count(1)


def _mask(text, secret):
    """text with the secret hidden, both as it is and in its shell-quoted form (sudo_refresh sends the quoted form)"""
    if not secret:
        return text
    return text.replace(shlex.quote(secret), "***").replace(secret, "***")


def _framed(cmd):
    """(tag, command line): the line prints __B<tag>__, runs cmd, then prints __D<tag>_<exit status>__"""
    tag = "%d_%d" % (os.getpid(), next(_seq))
    return tag, "printf '__B%s__\\n' " + tag + "; " + cmd + "; printf '__D%s_%d__\\n' " + tag + " $?"


class KV:
    def __init__(self, port="COM6"):
        self.s = serial.Serial(port, 115200, timeout=0.2)

    def read_until(self, pattern, timeout):
        buf, t0 = "", time.time()
        while time.time() - t0 < timeout:
            buf += self.s.read(4096).decode(errors="replace")
            m = re.search(pattern, buf)
            if m:
                return buf, m
        return buf, None

    def login(self, user, pw):
        self.s.reset_input_buffer()
        self.s.write(b"\r\n")
        buf, m = self.read_until(r"login: $|[$#] $", 5)
        if m and m.group(0).startswith("login"):
            self.s.write(user.encode() + b"\r\n")
            buf, m = self.read_until(r"[Pp]assword: ?$", 10)
            if not m:
                raise RuntimeError("no password prompt: " + buf[-200:])
            self.s.write(pw.encode() + b"\r\n")
            buf, m = self.read_until(r"[$#] $|incorrect", 30)
            if not m or "incorrect" in m.group(0):
                raise RuntimeError("login failed: " + buf[-200:])
        elif not m:
            raise RuntimeError("no prompt: " + buf[-200:])
        # quiet the console: no colour, no pagers, wide terminal; unset HISTFILE so that commands carrying the sudo
        # password are never written to ~/.bash_history on the board
        self.run("unset HISTFILE; export TERM=dumb PAGER=cat GIT_PAGER=cat SYSTEMD_PAGER=cat; stty cols 400 -echo", 5)

    def run(self, cmd, timeout=30, secret=None):
        """Run one shell command; secret (e.g. the sudo password inside cmd) is masked in any error message."""
        tag, line = _framed(cmd)
        self.s.reset_input_buffer()
        self.s.write((line + "\r\n").encode())
        buf, m = self.read_until(r"__D%s_(\d+)__" % tag, timeout)
        if not m:
            raise RuntimeError(f"timeout running {_mask(cmd, secret)!r}: {_mask(buf[-300:], secret)}")
        begin = "__B%s__" % tag
        b = buf.rfind(begin, 0, m.start())
        out = buf[b + len(begin):m.start()] if b >= 0 else buf[:m.start()]
        return int(m.group(1)), out.strip("\r\n ")

    def sudo_refresh(self, pw):
        """Refresh the sudo credentials (the password goes through printf with shell quoting and its output is
        dropped) and confirm them with sudo -n. False when sudo does not accept the password."""
        _rc, out = self.run("printf '%s\\n' " + shlex.quote(pw) + " | sudo -S -v 2>/dev/null; "
                            "sudo -n true 2>/dev/null && echo SUDO_OK || echo SUDO_REFUSED", 20, secret=pw)
        return out.strip().endswith("SUDO_OK")

    def logout(self):
        self.s.write(b"stty echo; exit\r\n")
        time.sleep(1)
        self.s.close()


def put_file(kv, local, remote, chunk=900):
    """Copy a local file to the board through the console (base64 in short lines)."""
    import base64, hashlib
    data = open(local, "rb").read()
    b64 = base64.b64encode(data).decode()
    kv.run("rm -f /tmp/_put.b64", 10)
    for i in range(0, len(b64), chunk):
        kv.run(f"echo {b64[i:i + chunk]} >> /tmp/_put.b64", 10)
    rc, out = kv.run(f"base64 -d /tmp/_put.b64 > {remote} && sha256sum {remote} | cut -c1-64; rm -f /tmp/_put.b64", 20)
    ok = out.strip().splitlines()[-1] == hashlib.sha256(data).hexdigest()
    return ok


def stream(kv, cmd, timeout, on_line, secret=None):
    """Run a command and call on_line(text, host_time) for every output line as it arrives (only lines after this
    command's own begin marker). secret, if given, is masked in the timeout message."""
    tag, line_out = _framed(cmd)
    kv.s.reset_input_buffer()
    kv.s.write((line_out + "\r\n").encode())
    begin, end = "__B%s__" % tag, re.compile(r"__D%s_(\d+)__" % tag)
    buf, t0, started = "", time.time(), False
    while time.time() - t0 < timeout:
        buf += kv.s.read(4096).decode(errors="replace")
        while "\n" in buf:
            line, buf = buf.split("\n", 1)
            line = line.strip("\r ")
            if not started:                       # anything before our begin marker belongs to an earlier command
                started = begin in line           # a kernel message may share the line with the marker
                continue
            m = end.search(line)
            if m:
                return int(m.group(1))
            if line:
                on_line(line, time.time())
    raise RuntimeError(f"timeout streaming {_mask(cmd, secret)!r}")
