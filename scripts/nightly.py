"""02:00 scheduled entry point: quiesce only this project's running writers."""
import subprocess
import ops


def main():
    running=ops.compose('ps','--services','--status','running',stdout=subprocess.PIPE).stdout.decode().splitlines()
    writers=[service for service in ('frontend','backend','worker') if service in running]
    if writers: ops.compose('stop',*writers)
    try:
        ops.backup()
        ops.cleanup(14)
    finally:
        if writers: ops.compose('start',*writers)

if __name__ == '__main__': main()
