"""KV260 bring-up after power-on, over the serial console (PC side). Called by demo/pc/demo_up.ps1; can run alone.

usage (repository root; KV_PW holds the board console password, set only in this terminal session):
  python -B demo/pc/board_bringup.py [--port COM6] [--user ubuntu] [--boot-wait 300] [--load-pl] [--no-kiosk]
                                     [--break-journal]

What it does, in the order of demo/README.md sections 7.6 to 7.10, each step checked by the marker the manual names:
  1 waits for the console login prompt (the board is booting), logs in, refuses to go on while an encryption client
    (efnet_client) runs; never signals or interrupts one (README section 3)
  2 sets the board clock from the PC (section 7.8, optional line), brings up the demo network connection
    (nmcli con up edgefhe-demo, section 7.6) and prints GATEWAY_HOST and the board address
  3 only with --load-pl (the operator's explicit go-ahead): 02_load_pl.sh, 04_insmod.sh, the 15 s sustain check and
    the application self test (section 7.8); without it, a board whose PL is not loaded stops here
  4 preflight (section 7.9), which must end in GATEWAY_PREFLIGHT_PASS
  5 copies the owner screen (demo/ui: index.html, app.js, lib.mjs, style.css) into /opt/edgefhe-demo/ui when the
    board's copy differs, starts the gateway service if it is not active (section 7.10) and checks GET / is 200
  6 opens the owner form full screen in the auto-login desktop (firefox --kiosk); a missing desktop (for example a
    DisplayPort link that does not train) is reported as KIOSK_SKIPPED and is not fatal
  7 logs out, which releases COM6 for flow_server.py --board-journal
The password is masked in every line printed. Markers: BOARD_STEP <name> OK | SKIP, BOARD_INFO key=value,
BOARD_READY (exit 0); BOARD_STOP code=... (exit 1, nothing further changed); KIOSK_SKIPPED reason=... .
Python 3.10 standard library plus pyserial (through energy_probe/kv260/kv_console.py).
"""
import argparse
import hashlib
import os
import re
import shlex
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'energy_probe', 'kv260'))
import kv_console as K  # noqa: E402

PW = os.environ.get('KV_PW', '')
UI_FILES = ('index.html', 'app.js', 'lib.mjs', 'style.css')
URL = 'http://127.0.0.1:8080/'


class Stop(Exception):
    pass


def say(text):
    print(K._mask(str(text), PW), flush=True)


def run(kv, cmd, timeout=30, label=None, quiet=False):
    rc, out = kv.run(cmd, timeout, secret=PW)
    if not quiet:
        say(f'  $ {label or cmd}   [rc={rc}]')
        for line in out.splitlines()[-12:]:
            say('    ' + line)
    return rc, out


def must(kv, cmd, marker, timeout, label=None, code='STEP'):
    rc, out = run(kv, cmd, timeout, label)
    if marker not in out:
        raise Stop(f'{code} (expected {marker})')
    return out


def sudo(kv):
    if not kv.sudo_refresh(PW):
        raise Stop('SUDO_REFUSED (check KV_PW)')


def wait_for_console(port, seconds, break_journal=False):
    """Wait for a login prompt or a shell prompt on the console while the board boots. break_journal: the console's
    foreground may still be the `journalctl -f` that flow_server.py --board-journal left behind; send one Ctrl+C to
    end it (README 8.1). The gateway runs the encryption client under systemd, never in the console foreground."""
    import serial
    t0 = time.time()
    broke = False
    while time.time() - t0 < seconds:
        try:
            s = serial.Serial(port, 115200, timeout=0.5)
        except Exception as exc:  # the port is busy or absent
            raise Stop(f'TRANSPORT {port}: {exc}')
        try:
            s.write(b'\r\n')
            time.sleep(1.5)
            buf = s.read(8192).decode(errors='replace')
        finally:
            s.close()
        if re.search(r'login: *$|[$#] *$', buf.rstrip('\r\n ') + ' '):
            return
        if break_journal and not broke and buf.strip():
            s = serial.Serial(port, 115200, timeout=0.5)
            s.write(b'\x03')
            s.close()
            broke = True
            say('  sent one Ctrl+C to end the console foreground journalctl -f (--break-journal)')
            continue
        if buf.strip():
            say('  (booting) ' + buf.strip().splitlines()[-1][:120])
        time.sleep(5)
    raise Stop(f'BOOT_TIMEOUT no console prompt on {port} within {seconds} s (power and the micro-USB cable)')


def ui_differs(kv):
    local = {n: hashlib.sha256(open(os.path.join(ROOT, 'demo', 'ui', n), 'rb').read()).hexdigest() for n in UI_FILES}
    _rc, out = run(kv, 'cd /opt/edgefhe-demo/ui && sha256sum ' + ' '.join(UI_FILES), 20, quiet=True)
    board = {}
    for line in out.splitlines():
        parts = line.split()
        if len(parts) == 2:
            board[parts[1]] = parts[0]
    return [n for n in UI_FILES if board.get(n) != local[n]]


def open_kiosk(kv):
    _rc, xorg = run(kv, "ps -u ubuntu -o args= | grep -m1 -E '(^|/)Xorg ' || true", 15, quiet=True)
    m_disp = re.search(r'\s(:\d+)\b', xorg)
    m_auth = re.search(r'-auth\s+(\S+)', xorg)
    if not xorg.strip() or not m_disp:
        _rc, dmesg = run(kv, "sudo -n dmesg | grep -c 'failed to train the DP link' || true", 15, quiet=True)
        hint = ' (DisplayPort link does not train: use an active DP-to-HDMI adapter or a DP cable)' \
            if dmesg.strip().splitlines()[-1:] != ['0'] else ''
        say(f'KIOSK_SKIPPED reason=NO_DESKTOP_X_SESSION{hint}')
        return False
    uid = run(kv, 'id -u', 10, quiet=True)[1].strip().splitlines()[-1]
    base = f'XDG_RUNTIME_DIR=/run/user/{uid} DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/{uid}/bus'
    env = f'{base} DISPLAY={m_disp.group(1)}' + (f' XAUTHORITY={m_auth.group(1)}' if m_auth else '')
    # keep the screen awake during the demo
    run(kv, f'{base} gsettings set org.gnome.desktop.session idle-delay 0; '
            f'{base} gsettings set org.gnome.desktop.screensaver lock-enabled false', 20, quiet=True)
    run(kv, 'pkill -f "firefox.*--kiosk"; sleep 1; true', 15, quiet=True)
    _rc, out = run(kv, f'{env} setsid nohup firefox --kiosk {shlex.quote(URL)} >/tmp/edgefhe_kiosk.log 2>&1 '
                       '< /dev/null & sleep 12; pgrep -f "firefox.*--kiosk" >/dev/null && echo KIOSK_UP || '
                       '(grep -v update.go /tmp/edgefhe_kiosk.log | tail -n 3; echo KIOSK_DOWN)', 40,
                   label=f'firefox --kiosk {URL} on {m_disp.group(1)}')
    if 'KIOSK_UP' not in out:
        say('KIOSK_SKIPPED reason=FIREFOX_EXITED (see /tmp/edgefhe_kiosk.log on the board)')
        return False
    return True


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--port', default='COM6')
    ap.add_argument('--user', default='ubuntu')
    ap.add_argument('--boot-wait', type=int, default=300, help='seconds to wait for the console prompt')
    ap.add_argument('--load-pl', action='store_true', help='operator go-ahead to load the V8b PL (README 7.8)')
    ap.add_argument('--no-kiosk', action='store_true')
    ap.add_argument('--break-journal', action='store_true',
                    help='end a foreground journalctl -f left on the console by flow_server.py (one Ctrl+C)')
    a = ap.parse_args()
    if not PW:
        say('BOARD_STOP code=NO_KV_PW (set KV_PW in this terminal session)')
        return 1
    kv = None
    try:
        say('BOARD_STEP wait_console ...')
        wait_for_console(a.port, a.boot_wait, a.break_journal)
        kv = K.KV(a.port)
        kv.login(a.user, PW)
        say('BOARD_STEP login OK')
        _rc, out = run(kv, 'pgrep -a efnet_client || echo NO_CLIENT_RUNNING', 15)
        if 'NO_CLIENT_RUNNING' not in out:
            raise Stop('CLIENT_RUNNING (an encryption client is running; wait for it to end)')
        sudo(kv)
        # ---- clock and network (7.8 first line, 7.6)
        run(kv, f'sudo -n date -u -s @{int(time.time())} >/dev/null; date -u', 20, label='sudo date -u -s @<PC_EPOCH>')
        sudo(kv)                                          # the clock step makes sudo ask again
        say('BOARD_STEP clock OK')
        _rc, act = run(kv, 'nmcli -t -f NAME con show --active', 15)
        if 'edgefhe-demo' not in act.split():
            run(kv, 'sudo -n nmcli con up edgefhe-demo 2>&1 | tail -n 2', 60)
        _rc, host = run(kv, "sudo -n grep -oE '\"host\": *\"[^\"]+\"' /etc/edgefhe-demo/gateway.json "
                            "| grep -oE '[0-9.]+' | head -n 1", 15)
        host = host.strip().splitlines()[-1] if host.strip() else ''
        _rc, addr = run(kv, 'ip -4 -br addr show eth0', 15)
        _rc, route = run(kv, f'ip route get {host} 2>&1 | head -n 1', 15)
        say(f'BOARD_INFO gateway_host={host} board_eth0={" ".join(addr.split()[2:3])}')
        if 'unreachable' in route or not host:
            raise Stop(f'NETWORK no route to the cloud PC {host} (board cable in the demo router LAN port; '
                       'PC on the same router)')
        say('BOARD_STEP network OK')
        # ---- PL (7.8)
        _rc, node = run(kv, 'test -e /dev/edgefhe_v8b_dma && echo NODE_PRESENT || echo NODE_ABSENT', 10)
        if 'NODE_ABSENT' in node:
            if not a.load_pl:
                raise Stop('PL_NOT_LOADED (rerun with the operator go-ahead to load the PL: --load-pl)')
            must(kv, 'cd ~/edgefhe-v8b-r5 && bash scripts/02_load_pl.sh 2>&1 | tail -n 4',
                 'V8B_R5_PL_LOADED_AFI_PROVIDER_APPLIED', 200, code='PL_LOAD')
            must(kv, 'cd ~/edgefhe-v8b-r5 && bash scripts/04_insmod.sh 2>&1 | tail -n 4', 'V8B_PROXY_READY', 90,
                 code='INSMOD')
            sudo(kv)
            must(kv, 'cd ~/edgefhe-v8b-r5 && sudo -n test/board_enc_check sustain 15 8 2>&1 | tail -n 2',
                 'V8B_BOARD_SUSTAIN_PASS', 120, code='SUSTAIN')
            _rc, bd = run(kv, "sudo -n grep -oE '/home/[a-z]+/edgefhe-demo/build-[0-9a-f]+' "
                              "/etc/edgefhe-demo/gateway.json | head -n 1", 15)
            bd = bd.strip().splitlines()[-1]
            sudo(kv)
            must(kv, f'sudo -n {bd}/app/ef_app_pl_selftest {bd}/app/frozen_build/baseline/libedgefhe_os_prng.so '
                     '/dev/edgefhe_v8b_dma 2>&1 | tail -n 2', 'APPLICATION_PL_NATIVE_SELFTEST_PASS', 120,
                 label='sudo ef_app_pl_selftest ... /dev/edgefhe_v8b_dma', code='SELFTEST')
            say('BOARD_STEP pl_load OK')
        else:
            say('BOARD_STEP pl_load SKIP (already loaded this boot)')
        # ---- preflight (7.9)
        sudo(kv)
        must(kv, 'sudo -n python3 -I -B /opt/edgefhe-demo/edge/edgefhe_gateway.py preflight '
                 '--config /etc/edgefhe-demo/gateway.json 2>&1 | grep -E "FAIL|PASS" | tail -n 4',
             'GATEWAY_PREFLIGHT_PASS', 120, code='PREFLIGHT')
        say('BOARD_STEP preflight OK')
        # ---- owner screen files and gateway (7.10)
        stale = ui_differs(kv)
        if stale:
            run(kv, 'mkdir -p ~/edgefhe_ui_new', 10, quiet=True)
            for n in stale:
                if not K.put_file(kv, os.path.join(ROOT, 'demo', 'ui', n), f'/home/{a.user}/edgefhe_ui_new/{n}'):
                    raise Stop(f'UI_PUSH {n}')
            files = ' '.join(f'/home/{a.user}/edgefhe_ui_new/{n}' for n in stale)
            must(kv, f'sudo -n install -m 0644 -o root -g root {files} /opt/edgefhe-demo/ui/ && echo UI_INSTALLED',
                 'UI_INSTALLED', 30, code='UI_INSTALL')
            say(f'BOARD_STEP owner_ui OK (updated {", ".join(stale)})')
        else:
            say('BOARD_STEP owner_ui OK (already current)')
        _rc, active = run(kv, 'systemctl is-active edgefhe-demo', 10)
        if active.strip().splitlines()[-1:] != ['active']:
            sudo(kv)
            run(kv, 'sudo -n systemd-run --unit=edgefhe-demo --collect -p KillMode=mixed -p TimeoutStopSec=150 '
                    '/usr/bin/python3 -I -B /opt/edgefhe-demo/edge/edgefhe_gateway.py serve '
                    '--config /etc/edgefhe-demo/gateway.json', 30)
            time.sleep(4)
        must(kv, 'journalctl -u edgefhe-demo -b --no-pager | grep -q GATEWAY_SERVING && echo SERVING_OK', 'SERVING_OK', 20,
             code='GATEWAY')
        must(kv, f'curl -s -o /dev/null -w "HTTP %{{http_code}}" {URL}', 'HTTP 200', 15, code='GATEWAY_HTTP')
        say('BOARD_STEP gateway OK (GATEWAY_SERVING 127.0.0.1:8080)')
        # ---- the form on the board's monitor
        if a.no_kiosk:
            say('BOARD_STEP kiosk SKIP (--no-kiosk)')
        elif open_kiosk(kv):
            say('BOARD_STEP kiosk OK')
        say('BOARD_READY')
        return 0
    except Stop as exc:
        say(f'BOARD_STOP code={exc}')
        return 1
    except Exception as exc:
        say(f'BOARD_STOP code=EXCEPTION {exc}')
        return 1
    finally:
        if kv is not None:
            try:
                kv.logout()
            except Exception:
                pass


if __name__ == '__main__':
    sys.exit(main())
