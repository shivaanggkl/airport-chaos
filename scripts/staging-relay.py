"""Bridge the staging-only Unix socket over an operator's SSH session."""
import os
import select
import socket
import sys
from pathlib import Path

if (os.environ.get("RENDER_SERVICE_ID") != "srv-db246fflot8c73dp2p40"
        or os.environ.get("RENDER_GIT_BRANCH") != "staging"):
    sys.exit(1)

path, = Path("/tmp").glob("airport-chaos-07b-[0-9]*/metrics.sock")
if not path.is_socket() or any(p.is_symlink() or p.stat().st_uid != os.getuid() or p.stat().st_mode & 0o077
                               for p in (path, path.parent)):
    sys.exit(1)

with socket.socket(socket.AF_UNIX) as stream:
    stream.connect(str(path))
    while True:
        ready, _, _ = select.select([0, stream], [], [], 20)
        if not ready:
            break
        if stream in ready:
            data = stream.recv(16384)
            if not data:
                break
            sys.stdout.buffer.write(data)
            sys.stdout.buffer.flush()
        if 0 in ready:
            command = os.read(0, 32)
            if not command:
                break
            stream.sendall(command)
