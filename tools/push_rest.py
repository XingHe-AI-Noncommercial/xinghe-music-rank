#!/usr/bin/env python3
# 通用 GitHub REST contents API 推送：把「上一次提交」改动的文件逐个推到 main
# 用法：python3 tools/push_rest.py [--commit <sha>] [--msg <msg>]
# 默认取 HEAD 相对其父提交的改动，每个文件用 --msg 或提交的 message
import base64, json, sys, os, subprocess, urllib.request, urllib.error

TOKEN = open('/root/.github_token').read().strip()
REPO = 'XingHe-AI-Noncommercial/xinghe-music-rank'
BASE = 'https://api.github.com/repos/' + REPO + '/contents/'
BRANCH = 'main'
ROOT = '/root/workspace/xinghe-music-rank/'

args = sys.argv[1:]
commit = None; msg = None
while args:
    a = args.pop(0)
    if a == '--commit': commit = args.pop(0)
    elif a == '--msg': msg = args.pop(0)

def git(*c):
    return subprocess.run(['git', *c], cwd=ROOT, capture_output=True, text=True).stdout.strip()

if not commit:
    commit = git('rev-parse', 'HEAD')
if not msg:
    msg = git('log', '-1', '--format=%s', commit)
files = git('diff', '--name-only', commit + '~1', commit).split('\n')
files = [f for f in files if f]
print('提交:', commit[:8], '| 信息:', msg, '| 文件数:', len(files))

def call(method, url, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Authorization', 'Bearer ' + TOKEN)
    req.add_header('Accept', 'application/vnd.github+json')
    if data: req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or '{}')
    except Exception as e:
        return -1, {'error': str(e)}

ok_all = True
for path in files:
    full = ROOT + path
    if not os.path.exists(full):
        print('  !! 本地不存在(可能已删除):', path); ok_all = False; continue
    content = base64.b64encode(open(full, 'rb').read()).decode()
    st, info = call('GET', BASE + path.replace('[', '%5B').replace(']', '%5D') + '?ref=' + BRANCH)
    sha = info.get('sha') if st == 200 else None
    payload = {'message': msg, 'content': content, 'branch': BRANCH}
    if sha: payload['sha'] = sha
    st, info = call('PUT', BASE + path.replace('[', '%5B').replace(']', '%5D'), payload)
    if st in (200, 201):
        print('  OK ', path, '->', info.get('commit', {}).get('sha', '')[:8])
    else:
        print('  !! FAIL', path, st, json.dumps(info)[:160]); ok_all = False

st, info = call('GET', 'https://api.github.com/repos/' + REPO + '/git/ref/heads/' + BRANCH)
tip = info.get('object', {}).get('sha', '')[:8] if st == 200 else '?'
print('\n远端 main =', tip)
print('全部成功' if ok_all else '存在失败')
sys.exit(0 if ok_all else 1)
