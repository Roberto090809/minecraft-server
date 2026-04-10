import socket
import subprocess
import os

SOCKET_PATH = '/tmp/mc.sock'

if os.path.exists(SOCKET_PATH):
    os.remove(SOCKET_PATH)

server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
server.bind(SOCKET_PATH)
server.listen(5)
os.chmod(SOCKET_PATH, 0o777)

print('CMD server listening on ' + SOCKET_PATH, flush=True)

while True:
    conn, _ = server.accept()
    data = conn.recv(1024).decode().strip()
    if data:
        with open('/proc/1/fd/0', 'w') as f:
            f.write(data + '\n')
    conn.close()
