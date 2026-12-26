"""Pipe over verified Render SSH. No public maintenance route or credentials."""
import json
import os
from pathlib import Path
import re
import socket
import sys

targets = {
    'staging': ('srv-db246fflot8c73dp2p40', 'staging', '/var/data/staging-player-profiles.sqlite'),
    'production': ('srv-dahokh1594qs73ftqjdg', 'main', '/var/data/player-profiles.sqlite')
}


def require(ok):
    if not ok:
        raise SystemExit('Release control refused. Check identity, drain, and maintenance status.')


def control(scope, runtime, command, candidate=None):
    expected = tuple(os.getenv(k) for k in ('RENDER_SERVICE_ID', 'RENDER_GIT_BRANCH', 'AIRPORT_CHAOS_PROFILE_DB'))
    require(targets.get(scope) == expected and os.getenv('RENDER') == 'true')
    require(re.fullmatch('[0-9a-f]{40}', runtime) and os.getenv('RENDER_GIT_COMMIT') == runtime)
    require((command == 'status' and candidate is None) or
            (scope == 'staging' and command == 'restart' and candidate == runtime) or
            (command in ('pause', 'handoff') and candidate != runtime and re.fullmatch('[0-9a-f]{40}', candidate or '')))

    live = set(Path('/proc/net/unix').read_text().split())
    paths = [p for p in Path('/tmp').glob('ac-release-*/control.sock') if str(p) in live]
    require(len(paths) == 1 and paths[0].is_socket())
    path = paths[0]
    for item in (path.parent, path):
        require(not item.is_symlink() and item.stat().st_uid == os.getuid() and not item.stat().st_mode & 0o077)
    with socket.socket(socket.AF_UNIX) as client:
        client.settimeout(10)
        client.connect(str(path))
        message = ' '.join(filter(None, [command, runtime, candidate]))
        client.sendall((message + '\n').encode())
        state = json.loads(client.makefile('rb').readline(1024))
    require(state['scope'] == scope and state['runtime'] == runtime)
    if candidate:
        if command in ('pause', 'restart'):
            require(state['phase'] == 'draining')
        else:
            require(state['phase'] == 'sealed' and state['candidate'] == candidate)
    print(json.dumps(state))


try:
    control(*sys.argv[1:])
except (KeyError, OSError, TypeError, ValueError):
    raise SystemExit('Release control unavailable. Keep traffic closed.')
