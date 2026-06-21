import subprocess, time, os, signal
os.chdir('/home/z/my-project')
LOG = open('/home/z/my-project/dev.log', 'a')
SUP = open('/home/z/my-project/supervisor.log', 'a')

def write_sup(msg):
    SUP.write(msg + '\n')
    SUP.flush()

write_sup(f'[{time.strftime("%Y-%m-%d %H:%M:%S")}] supervisor started, pid={os.getpid()}')

while True:
    write_sup(f'[{time.strftime("%Y-%m-%d %H:%M:%S")}] launching next dev')
    try:
        proc = subprocess.Popen(
            ['./node_modules/.bin/next', 'dev', '-p', '3000'],
            stdout=LOG, stderr=subprocess.STDOUT,
            cwd='/home/z/my-project',
            preexec_fn=os.setsid
        )
        # Wait for process to exit (blocking)
        rc = proc.wait()
        write_sup(f'[{time.strftime("%Y-%m-%d %H:%M:%S")}] next dev exited rc={rc}, respawning in 1s')
    except Exception as e:
        write_sup(f'[{time.strftime("%Y-%m-%d %H:%M:%S")}] ERROR: {e}')
    time.sleep(1)
