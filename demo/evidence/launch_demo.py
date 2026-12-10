"""Run the PC rehearsal or open a TLS before/after comparison of a saved capture."""

import argparse
from html import escape
import os
from pathlib import Path
import shutil
from string import Template
import subprocess
import sys
import tempfile
import venv

from efhe_verify import Tshark, VerifyError, find_tool, utf8_stdio


HERE = Path(__file__).resolve().parent


def require_tool(name):
    path = find_tool(name)
    if not path:
        raise VerifyError(f"找不到 {name}。請安裝 Wireshark 與 Npcap。")
    return path


def write_comparison_page(output, port, connection_count, frame_status, samples, ciphertext, mock):
    template = Template((HERE / "tls_comparison.html").read_text(encoding="utf-8"))
    if mock:
        source = "PC 演練 · 使用測試資料"
        payload = "這次電腦送出 4 份測試資料，雲端回傳 1 份測試結果。實板展示時，這四份資料對應自評健康、高血壓、BMI 和年齡層。"
        board = "這場是 PC 模擬，沒有板端量測。"
    else:
        source = "匯入的抓包 · 板端結果待核對"
        payload = "實板演示時，板子把加密資料送到雲端，再收回加密的結果。"
        board = "請搭配同場 KV260 的 PL 執行紀錄及板端解密結果。"
    after_title = "現在看得到傳送格式了" if samples else "看得到解密後的 TLS 握手"
    if not samples:
        payload = "純握手測試也能解開 TLS。請看下方是否辨識到 EFHE 資料。"
    rows = []
    for kind, (frame, wire_size, payload_size) in sorted(samples.items()):
        direction = {"1": "用戶端 → 雲端", "2": "雲端 → 用戶端"}[kind]
        rows.append(
            f"<tr><th scope='row'>{direction}<br>封包 #{frame}</th>"
            f"<td>該封包 {wire_size:,} B</td>"
            f"<td>這一整筆資料 {payload_size:,} B</td></tr>"
        )
    evidence = ""
    if rows:
        evidence = (
            '<details class="evidence"><summary>展開 Wireshark 證據</summary>'
            '<p>封包編號可在 Wireshark 查找。一筆資料會分段傳送，所以一個封包可能只裝了其中一部分。</p>'
            '<div class="table-scroll"><table><thead><tr><th scope="col">方向與編號</th>'
            '<th scope="col">單一封包</th><th scope="col">整筆資料</th></tr></thead>'
            f'<tbody>{"".join(rows)}</tbody></table></div></details>'
        )
    if ciphertext:
        frame, preview = ciphertext
        excerpt = f'<code>{escape(preview)} …</code><p class="caption">封包 #{frame} 的 TLS 密文片段</p>'
    else:
        excerpt = '<code>Encrypted Application Data</code>'
    page = output / "tls_comparison.html"
    lanes = []
    for kind in sorted(samples):
        if kind == "1":
            label = "送出 4 份測試資料" if mock else "送出資料"
            arrow = "arrow"
        else:
            label = "傳回 1 份測試結果" if mock else "傳回結果"
            arrow = "arrow back"
        lanes.append(f'<div class="lane">{label}<i class="{arrow}" aria-hidden="true"></i></div>')
    flow = ""
    if lanes:
        flow = ('<figure class="flow" aria-label="這次抓到的資料傳送方向">'
                '<div class="node"><span aria-hidden="true">💻</span>用戶端</div>'
                f'<div class="lanes">{"".join(lanes)}</div>'
                '<div class="node"><span aria-hidden="true">☁️</span>雲端</div></figure>')
    page.write_text(template.substitute(
        source=escape(source), port=port, connections=connection_count, flow=flow,
        after_title=escape(after_title), payload=escape(payload),
        after_contents=("開頭的 <code>EFHEW001</code> 告訴我們這是 EdgeFHE 傳的資料。實板送出的資料還有一層加密。" if samples
                        else "可讀取 TLS 加密握手欄位"),
        frame_status=escape(frame_status), board=escape(board), evidence=evidence, excerpt=excerpt,
    ), encoding="utf-8")
    return page


def comparison(capture, keylog, port, output, open_windows, *, mock=False):
    wireshark = require_tool("Wireshark") if open_windows else None
    editcap = require_tool("editcap")
    for path in (capture, keylog):
        if not path.is_file():
            raise VerifyError(f"找不到檔案：{path}")
    if not keylog.stat().st_size:
        raise VerifyError("TLS 金鑰紀錄是空的。請選擇這次連線的 tls_keys.log。")

    before = output / "tls_before.pcapng"
    after = output / "tls_after.pcapng"
    subprocess.run([editcap, "--discard-all-secrets", str(capture), str(before)], check=True)
    if wireshark:
        shutil.copyfile(before, after)
    decode = ["-d", f"tcp.port=={port},tls"]
    lua = ["-X", f"lua_script:{HERE / 'efhe.lua'}", "-o", f"efhe.port:{port}"]
    display = ["-Y", f"tcp.port == {port}"]
    raw = ["-r", str(before), *decode, "-o", "tls.keylog_file:"]
    decrypted = ["-r", str(before), *decode, "-o", f"tls.keylog_file:{keylog}"]

    tshark = Tshark()
    try:
        fields = ["-T", "fields", "-e", "tcp.stream", "-e", "tls.handshake.type"]
        packets = tshark.run([*raw, "-n", *display, *fields]).splitlines()
        if not packets:
            raise VerifyError(f"抓包沒有 TCP {port} 的流量。請確認網卡、鏡像方向與埠號。")
        streams = {
            stream for stream, _, types in (line.partition("\t") for line in packets)
            if "1" in types.split(",")
        }
        if not streams:
            raise VerifyError("抓包缺少 Client Hello。請在建立 TLS 連線之前開始擷取。")
        extensions = tshark.run([*decrypted, "-n", "-Y", f"tcp.port == {port} && tls.handshake.type == 8",
                                "-T", "fields", "-e", "tcp.stream"]).splitlines()
        decrypted_streams = streams.intersection(extensions)
        if not decrypted_streams:
            raise VerifyError("TLS 未解密。請確認同一場的金鑰紀錄，並檢查是否擷取了雙向握手與完整封包。")
        print("TLS 解密成功", flush=True)
        parsed = subprocess.run(
            [tshark.path, *decrypted, "-n", *lua, "-Y", f"tcp.port == {port} && efhe.magic",
             "-T", "fields", "-e", "tcp.stream", "-e", "frame.number", "-e", "frame.len",
             "-e", "efhe.kind", "-e", "efhe.payload_bytes"],
            env=tshark.env, capture_output=True, encoding="utf-8", errors="replace",
        )
        samples = {}
        if parsed.returncode or "Lua: Error" in parsed.stderr:
            frame_status = "EFHE 解析器未啟用或執行失敗。請檢查 Wireshark 的 Lua 支援與 efhe.lua。"
            if parsed.stderr:
                print(parsed.stderr.strip()[-500:])
        else:
            for row in parsed.stdout.splitlines():
                stream, frame, wire_size, kinds, sizes = row.split("\t")
                if stream not in decrypted_streams:
                    continue
                for kind, size in zip(kinds.split(","), sizes.split(",")):
                    if kind in ("1", "2"):
                        samples.setdefault(kind, (int(frame), int(wire_size), int(size)))
            if samples.keys() == {"1", "2"}:
                frame_status = "看到用戶端送出資料，也看到雲端傳回結果。"
            elif samples:
                frame_status = "只辨識到單向 EFHE 訊框。請確認請求、回應與完整抓包。"
            else:
                frame_status = "沒有辨識到 EFHE 訊框。純 TLS 握手或文字測試會出現這個結果。"
        ciphertext = None
        if samples:
            frame = next(iter(samples.values()))[0]
            value = tshark.run([*raw, "-n", "-Y", f"frame.number == {frame} && tls.app_data",
                                "-T", "fields", "-E", "occurrence=f", "-e", "tls.app_data"]).strip()
            if value:
                preview = bytes.fromhex(value.replace(":", ""))[:16].hex(" ")
                ciphertext = (frame, preview)
        print(frame_status)
    finally:
        tshark.close()

    print("KV260 板端結果需依該場的板端紀錄驗證。")
    page = write_comparison_page(output, port, len(decrypted_streams), frame_status, samples, ciphertext, mock)
    print(f"解密前後比較頁：{page}")
    print(f"解密前抓包：{before}")
    if wireshark:
        subprocess.Popen([wireshark, *raw, *lua, *display])
        subprocess.Popen([wireshark, "-r", str(after), *decrypted[2:], *lua, *display])
        os.startfile(str(page))


def run_mock(open_windows):
    for tool in ("dumpcap", "tshark", "editcap", "capinfos"):
        require_tool(tool)
    if open_windows:
        require_tool("Wireshark")
    run = Path(tempfile.mkdtemp(prefix="edgefhe_demo_"))
    print(f"演練資料夾：{run}（包含一次性憑證與 TLS 金鑰）", flush=True)
    python = sys.executable
    try:
        import cryptography  # noqa: F401
    except ImportError:
        environment = run / "venv"
        print("建立本次演練的 Python 環境並安裝 cryptography。", flush=True)
        venv.EnvBuilder(with_pip=True).create(environment)
        python = str(environment / "Scripts" / "python.exe")
        subprocess.run([python, "-m", "pip", "install", "cryptography"], check=True)
    work = run / "run"
    result = subprocess.run([python, "-B", str(HERE / "tests" / "run_mock_chain.py"),
                             "--pki-python", "--keep", "--work", str(work)])
    if result.returncode:
        return result.returncode
    uniform = work / "uniform"
    capture = uniform / "capture.pcapng"
    tshark = Tshark()
    try:
        ports = set(tshark.run(["-r", str(capture), "-n", "-Y", "tcp.flags.syn == 1 && tcp.flags.ack == 0",
                               "-T", "fields", "-e", "tcp.dstport"]).split())
    finally:
        tshark.close()
    if len(ports) != 1:
        raise VerifyError("無法從模擬抓包辨識唯一的 TLS 服務埠。")
    print(f"PC 模擬報告：{uniform / 'report.html'}", flush=True)
    comparison(capture, uniform / "tls_keys.log", tcp_port(ports.pop()), run, open_windows, mock=True)
    return 0


def tcp_port(value):
    port = int(value)
    if not 1 <= port <= 65535:
        raise argparse.ArgumentTypeError("TCP 埠必須介於 1 與 65535。")
    return port


def main():
    utf8_stdio()
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    mock = modes.add_parser("mock", help="執行本機 PC 封包演練")
    compare = modes.add_parser("compare", help="對照已儲存的抓包與同一場的 TLS 金鑰")
    for mode in (mock, compare):
        mode.add_argument("--no-open", action="store_true", help="執行檢查和產生比較頁，略過開啟視窗")
    compare.add_argument("capture", type=Path)
    compare.add_argument("keylog", type=Path)
    compare.add_argument("--port", type=tcp_port, default=18443)
    args = parser.parse_args()
    try:
        if args.mode == "mock":
            return run_mock(not args.no_open)
        output = Path(tempfile.mkdtemp(prefix="edgefhe_compare_"))
        comparison(args.capture.resolve(), args.keylog.resolve(), args.port, output, not args.no_open)
        return 0
    except (VerifyError, OSError, subprocess.CalledProcessError) as exc:
        print(f"演練工具停止：{exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
