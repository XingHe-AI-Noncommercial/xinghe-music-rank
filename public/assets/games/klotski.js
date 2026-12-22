// 华容道 · 4×5 · 经典横刀立马 · 移动曹操到下方出口
(function () {
  window.GameModules = window.GameModules || {};
  var COLS = 4, ROWS = 5, CELL = 64;

  window.GameModules.klotski = function (container) {
    container.innerHTML = '';
    var pieces = [], over = false, selected = null, moves = 0;

    var wrap = document.createElement('div');
    wrap.style.textAlign = 'center';
    var status = document.createElement('div');
    status.className = 'hint';
    status.style.marginBottom = '8px';
    var boardEl = document.createElement('div');
    boardEl.style.cssText = 'position:relative;width:' + (COLS * CELL) + 'px;height:' + (ROWS * CELL) + 'px;margin:0 auto;background:#b98a4a;border:2px solid #8a6a3a;border-radius:8px;overflow:hidden;touch-action:none;user-select:none;';
    var btnWrap = document.createElement('div');
    btnWrap.className = 'row';
    btnWrap.style.cssText = 'justify-content:center;margin-top:10px;';
    var restart = document.createElement('button');
    restart.className = 'btn';
    restart.textContent = '重开';
    btnWrap.appendChild(restart);
    wrap.appendChild(status);
    wrap.appendChild(boardEl);
    wrap.appendChild(btnWrap);
    container.appendChild(wrap);
    wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function layout() {
      pieces = [
        { id: 'cao', name: '曹操', r: 0, c: 1, w: 2, h: 2, color: '#c0392b' },
        { id: 'zhang', name: '张飞', r: 0, c: 0, w: 1, h: 2, color: '#2980b9' },
        { id: 'ma', name: '马超', r: 0, c: 3, w: 1, h: 2, color: '#27ae60' },
        { id: 'guan', name: '关羽', r: 2, c: 0, w: 2, h: 1, color: '#e67e22' },
        { id: 'zhao', name: '赵云', r: 2, c: 2, w: 1, h: 2, color: '#8e44ad' },
        { id: 'huang', name: '黄忠', r: 2, c: 3, w: 1, h: 2, color: '#d35400' },
        { id: 'zu1', name: '卒', r: 3, c: 0, w: 1, h: 1, color: '#7f8c8d' },
        { id: 'zu2', name: '卒', r: 3, c: 1, w: 1, h: 1, color: '#7f8c8d' },
        { id: 'zu3', name: '卒', r: 4, c: 0, w: 1, h: 1, color: '#7f8c8d' },
        { id: 'zu4', name: '卒', r: 4, c: 3, w: 1, h: 1, color: '#7f8c8d' }
      ];
    }

    function gridOf() {
      var g = [];
      for (var r = 0; r < ROWS; r++) {
        g[r] = [];
        for (var c = 0; c < COLS; c++) g[r][c] = null;
      }
      for (var i = 0; i < pieces.length; i++) {
        var p = pieces[i];
        for (var a = 0; a < p.h; a++) {
          for (var b = 0; b < p.w; b++) g[p.r + a][p.c + b] = p;
        }
      }
      return g;
    }

    function canSlide(p, dr, dc) {
      var g = gridOf();
      var nr = p.r + dr, nc = p.c + dc;
      if (nr < 0 || nc < 0 || nr + p.h > ROWS || nc + p.w > COLS) return false;
      for (var a = 0; a < p.h; a++) {
        for (var b = 0; b < p.w; b++) {
          var rr = nr + a, cc = nc + b;
          if (g[rr][cc] !== null && g[rr][cc] !== p) return false;
        }
      }
      return true;
    }

    function tryMove(p, dr, dc) {
      if (!canSlide(p, dr, dc)) return false;
      p.r += dr;
      p.c += dc;
      moves++;
      render();
      if (p.id === 'cao' && p.r === 3 && p.c === 1) {
        over = true;
        XH.toast('曹操成功逃出华容道！共 ' + moves + ' 步');
      }
      return true;
    }

    function cellFromEvent(e) {
      var rect = boardEl.getBoundingClientRect();
      var x = e.clientX - rect.left, y = e.clientY - rect.top;
      var c = Math.floor(x / CELL), r = Math.floor(y / CELL);
      return { r: Math.max(0, Math.min(ROWS - 1, r)), c: Math.max(0, Math.min(COLS - 1, c)) };
    }

    boardEl.addEventListener('click', function (e) {
      if (over) return;
      var cell = cellFromEvent(e);
      var g = gridOf();
      var p = g[cell.r][cell.c];
      if (p) {
        selected = (selected === p) ? null : p;
        render();
        return;
      }
      if (selected) {
        var dr = 0, dc = 0;
        var cy = selected.r + selected.h / 2, cx = selected.c + selected.w / 2;
        var dy = cell.r + 0.5 - cy, dx = cell.c + 0.5 - cx;
        if (Math.abs(dx) >= Math.abs(dy)) dc = (dx > 0 ? 1 : -1);
        else dr = (dy > 0 ? 1 : -1);
        if (!tryMove(selected, dr, dc)) XH.toast('无法向该方向移动', true);
      }
    });

    function render() {
      boardEl.innerHTML = '';
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var bg = document.createElement('div');
          bg.style.cssText = 'position:absolute;left:' + (c * CELL) + 'px;top:' + (r * CELL) + 'px;width:' + CELL + 'px;height:' + CELL + 'px;border:1px solid rgba(0,0,0,.15);pointer-events:none;';
          boardEl.appendChild(bg);
        }
      }
      var exit = document.createElement('div');
      exit.style.cssText = 'position:absolute;left:' + (1 * CELL) + 'px;top:' + (4 * CELL) + 'px;width:' + (2 * CELL) + 'px;height:' + CELL + 'px;background:rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.8);font-size:12px;pointer-events:none;';
      exit.textContent = '出口';
      boardEl.appendChild(exit);
      for (var i = 0; i < pieces.length; i++) {
        (function (p) {
          var el = document.createElement('div');
          el.style.cssText = 'position:absolute;left:' + (p.c * CELL) + 'px;top:' + (p.r * CELL) + 'px;width:' + (p.w * CELL) + 'px;height:' + (p.h * CELL) + 'px;background:' + p.color + ';border-radius:6px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:' + (p.w * p.h > 1 ? 15 : 11) + 'px;cursor:pointer;box-shadow:0 2px 4px rgba(0,0,0,.3);border:' + (selected === p ? '2px solid #fff' : '1px solid rgba(0,0,0,.25)') + ';';
          el.textContent = p.name;
          boardEl.appendChild(el);
        })(pieces[i]);
      }
      status.textContent = '点击棋子选中，再点空格移动 · 已走 ' + moves + ' 步 · 目标：曹操到下方出口';
    }

    function reset() {
      layout();
      over = false;
      selected = null;
      moves = 0;
      render();
    }

    restart.onclick = function () { reset(); };
    reset();
  };
})();
