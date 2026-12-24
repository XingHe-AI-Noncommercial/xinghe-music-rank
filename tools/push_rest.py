#!/usr/bin/env python3
# 通过 GitHub REST contents API 逐个文件提交（每个文件用真实 commit message）
import base64, json, sys, urllib.request, urllib.error, os

TOKEN = open('/root/.github_token').read().strip()
REPO = 'XingHe-AI-Noncommercial/xinghe-music-rank'
BASE = 'https://api.github.com/repos/' + REPO + '/contents/'
BRANCH = 'main'

def call(method, url, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Authorization', 'Bearer ' + TOKEN)
    req.add_header('Accept', 'application/vnd.github+json')
    if data: req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or '{}')
    except Exception as e:
        return -1, {'error': str(e)}

# (path, message) 按顺序提交；每个 PUT 提交到 main 分支
files = [
    ('functions/api/birthday.js', '生日创建仅限管理员（cookie 校验）'),
    ('public/birthday.html', '生日页：非管理员提示、寿星贺页删除按钮'),
    ('public/404.html', '新增 404 页面'),
    ('functions/[[path]].js', '新增 404 兜底函数'),
    ('public/assets/style.css', '复古宫格下移、tile 方块按钮'),
    ('tools/verify-birthday404.mjs', '新增生日门禁/404 验证脚本'),
]

repo = '/root/workspace/xinghe-music-rank/'
ok_all = True
for path, msg in files:
    full = repo + path
    if not os.path.exists(full):
        print('  !! 本地不存在:', path); ok_all = False; continue
    content = base64.b64encode(open(full, 'rb').read()).decode()
    # 取当前文件 sha（存在则需提供）
    st, info = call('GET', BASE + path + '?ref=' + BRANCH)
    sha = info.get('sha') if st == 200 else None
    payload = {'message': msg, 'content': content, 'branch': BRANCH}
    if sha: payload['sha'] = sha
    st, info = call('PUT', BASE + path, payload)
    if st in (200, 201):
        print('  OK ', path, '->', info.get('commit', {}).get('sha', '')[:8])
    else:
        print('  !! FAIL', path, st, json.dumps(info)[:180]); ok_all = False

# 校验最终 ref
st, info = call('GET', 'https://api.github.com/repos/' + REPO + '/git/ref/heads/' + BRANCH)
tip = info.get('object', {}).get('sha', '')[:8] if st == 200 else '?'
print('\n远端 main =', tip)
print('全部成功' if ok_all else '存在失败')
sys.exit(0 if ok_all else 1)
