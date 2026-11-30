"""Project-scoped operations, no global docker prune and no implicit volume removal."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
BACKUPS = ROOT/'backups'

def compose(*args, **kwargs):
    return subprocess.run(['docker', 'compose', '--project-directory', str(ROOT), *args], check=True, **kwargs)

def output_to(path, *args):
    with path.open('wb') as f: compose(*args, stdout=f)
    path.chmod(0o600)

def cqlsh(*args, **kwargs):
    command = 'if [ -n "${CASSANDRA_USERNAME:-}" ]; then exec cqlsh -u "$CASSANDRA_USERNAME" -p "$CASSANDRA_PASSWORD" "$@"; else exec cqlsh "$@"; fi'
    return compose('exec', '-T', 'cassandra', 'sh', '-c', command, 'sh', *args, **kwargs)

def backup():
    directory = BACKUPS/dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    directory.mkdir(parents=True, exist_ok=False, mode=0o700)
    try:
        output_to(directory/'postgres.dump', 'exec', '-T', 'postgres', 'sh', '-c', 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc')
        compose('exec', '-T', 'cassandra', 'nodetool', 'snapshot', '-t', directory.name, 'medical_audit', stdout=subprocess.DEVNULL)
        with (directory/'cassandra-schema.cql').open('wb') as schema: cqlsh('-e', 'DESCRIBE KEYSPACE medical_audit', stdout=schema)
        (directory/'cassandra-schema.cql').chmod(0o600)
        cqlsh('-e', "COPY medical_audit.events TO '/tmp/medical-audit.csv' WITH HEADER=TRUE", stdout=subprocess.DEVNULL)
        output_to(directory/'audit.csv', 'exec', '-T', 'cassandra', 'cat', '/tmp/medical-audit.csv')
        compose('exec', '-T', 'cassandra', 'rm', '/tmp/medical-audit.csv')
        # Export pins/blocks and deployment data using helper services scoped by compose volume names.
        compose('stop', 'ipfs', stdout=subprocess.DEVNULL)
        try:
            output_to(directory/'ipfs.tar', 'run', '--rm', '--no-deps', '--entrypoint', 'tar', 'ipfs', '-C', '/data/ipfs', '-cf', '-', '.')
        finally:
            compose('start', 'ipfs', stdout=subprocess.DEVNULL)
        if (ROOT/'deployment.json').exists(): shutil.copy2(ROOT/'deployment.json', directory/'deployment.json')
        if (ROOT/'deployment-sepolia.json').exists(): shutil.copy2(ROOT/'deployment-sepolia.json', directory/'deployment-sepolia.json')
        if (ROOT/'.env.audit-admin').exists():
            shutil.copy2(ROOT/'.env.audit-admin',directory/'cassandra-admin.env')
            (directory/'cassandra-admin.env').chmod(0o600)
        shutil.copy2(ROOT/'.env', directory/'keys.env')
        (directory/'keys.env').chmod(0o600)
        checks = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in directory.iterdir() if p.is_file()}
        (directory/'manifest.json').write_text(json.dumps({'version':1,'createdAt':directory.name,'files':checks}, indent=2))
        # Snapshot exported as logical CSV, clear exactly the snapshot just taken.
        compose('exec', '-T', 'cassandra', 'nodetool', 'clearsnapshot', '-t', directory.name, 'medical_audit', stdout=subprocess.DEVNULL)
        print(directory)
    except Exception:
        (directory/'INCOMPLETE').write_text('Do not restore: backup failed.')
        raise

def validate(directory):
    directory = directory.resolve()
    if (directory/'INCOMPLETE').exists(): raise ValueError('INCOMPLETE_BACKUP')
    manifest = json.loads((directory/'manifest.json').read_text())
    for name, expected in manifest['files'].items():
        if Path(name).name != name: raise ValueError('INVALID_MANIFEST_PATH')
        if hashlib.sha256((directory/name).read_bytes()).hexdigest() != expected: raise ValueError('CHECKSUM_MISMATCH')
    return directory

def restore(directory, confirm):
    directory = validate(directory)
    if confirm != 'RESTORE_MEDICAL_LEDGER': raise ValueError('Pass --confirm RESTORE_MEDICAL_LEDGER; this replaces this project data.')
    compose('stop', 'backend', 'worker', 'frontend', stdout=subprocess.DEVNULL)
    # Explicit data replacement; never touch another Docker project's resources.
    with (directory/'postgres.dump').open('rb') as f:
        compose('exec', '-T', 'postgres', 'sh', '-c', 'pg_restore --clean --if-exists --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB"', stdin=f)
    compose('cp', str(directory/'audit.csv'), 'cassandra:/tmp/medical-audit.csv')
    if (ROOT/'.env.audit-admin').exists():
        # Authenticated cluster schema/roles are initialized by the administrator first.
        cqlsh('-e', 'SELECT event_id FROM medical_audit.events LIMIT 1', stdout=subprocess.DEVNULL)
    else:
        cqlsh('-e', (directory/'cassandra-schema.cql').read_text().replace('CREATE KEYSPACE ', 'CREATE KEYSPACE IF NOT EXISTS ').replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS '))
    cqlsh('-e', "TRUNCATE medical_audit.events; COPY medical_audit.events FROM '/tmp/medical-audit.csv' WITH HEADER=TRUE")
    compose('exec', '-T', 'cassandra', 'rm', '/tmp/medical-audit.csv')
    compose('stop', 'ipfs', stdout=subprocess.DEVNULL)
    with (directory/'ipfs.tar').open('rb') as f:
        compose('run', '--rm', '--no-deps', '--entrypoint', 'sh', 'ipfs', '-c', 'find /data/ipfs -mindepth 1 -maxdepth 1 -exec rm -rf {} +; tar -C /data/ipfs -xf -', stdin=f)
    print('Restore DB/IPFS complete. Restore keyring from keys.env securely; verify the configured network/contract before restarting apps. Sepolia is external: do not redeploy for a restore. Local Hardhat history remains ephemeral.')

def cleanup(days):
    if days < 1: raise ValueError('Retention must be >=1 day')
    cutoff = dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=days)
    for path in BACKUPS.iterdir() if BACKUPS.exists() else []:
        if path.is_symlink() or not path.is_dir() or not path.name.endswith('Z'): continue
        try: when = dt.datetime.strptime(path.name, '%Y%m%dT%H%M%SZ').replace(tzinfo=dt.timezone.utc)
        except ValueError: continue
        if when < cutoff and (path/'manifest.json').is_file(): shutil.rmtree(path)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['start','stop','health','backup','restore','cleanup','test'])
    parser.add_argument('--directory', type=Path)
    parser.add_argument('--confirm', default='')
    parser.add_argument('--days', type=int, default=14)
    args = parser.parse_args()
    if args.action == 'start': compose('up','-d','--build')
    elif args.action == 'stop': compose('stop')
    elif args.action == 'health': compose('ps')
    elif args.action == 'backup': backup()
    elif args.action == 'restore': restore(args.directory, args.confirm)
    elif args.action == 'cleanup': cleanup(args.days)
    elif args.action == 'test':
        subprocess.run(['npm.cmd' if os.name=='nt' else 'npm','test'],cwd=ROOT,check=True)
        subprocess.run(['npm.cmd' if os.name=='nt' else 'npm','run','build'],cwd=ROOT,check=True)

if __name__ == '__main__': main()
