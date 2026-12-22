// 2048 · 4×4 · 方向键 + 手机滑动 · 合并相同数字到 2048
(function () {
  window.GameModules = window.GameModules || {};
  window.GameCleanups = window.GameCleanups || {};
  var N = 4, CELL = 72;

  window.GameModules.game2048 = function (container) {
    container.innerHTML = '';
    var board = [], cells = [], score = 0, over = false, won = false;

    var wrap = document.createElement('div');
    wrap.style.textAlign = 'center';
    var status = document.createElement('div');
    status.className = 'hint';
    status.style.marginBottom = '8px';
    var boardEl = document.createElement('div');
    boardEl.style.cssText = 'display:inline-grid;grid-template-columns:repeat(' + N + ',' + CELL + 'px);gap:6px;padding:8px;background:#3a3a44;border-radius:10px;border:1px solid var(--line);touch-action:none;user-select:none;';
    var btnWrap = document.createElement('div');
    btnWrap.className = 'row';
    btnWrap.style.cssText = 'justify-content:center;margin-top:10px;';
    var restart = document.createElement('button');
    restart.className = 'btn';
    restart.textContent = '新一局';
    btnWrap.appendChild(restart);
    wrap.appendChild(status);
    wrap.appendChild(boardEl);
    wrap.appendChild(btnWrap);
    container.appendChild(wrap);
    wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    var COLORS = {
      2: { bg: '#eee4da', fg: '#776e65' },
      4: { bg: '#ede0c8', fg: '#776e65' },
      8: { bg: '#f2b179', fg: '#fff' },
      16: { bg: '#f59563', fg: '#fff' },
      32: { bg: '#f67c5f', fg: '#fff' },
      64: { bg: '#f65e3b', fg: '#fff' },
      128: { bg: '#edcf72', fg: '#fff' },
      256: { bg: '#edcc61', fg: '#fff' },
      512: { bg: '#edc850', fg: '#fff' },
      1024: { bg: '#edc53f', fg: '#fff' },
      2048: { bg: '#edc22e', fg: '#fff' }
    };

    function build() {
      boardEl.innerHTML = '';
      cells = [];
      for (var i = 0; i < N * N; i++) {
        var cell = document.createElement('div');
        cell.style.cssText = 'width:' + CELL + 'px;height:' + CELL + 'px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px;border-radius:8px;background:#4a4a55;';
        cells.push(cell);
        boardEl.appendChild(cell);
      }
    }

    function emptyCells() {
      var list = [];
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          if (board[r][c] === 0) list.push({ r: r, c: c });
        }
      }
      return list;
    }

    function addRandom() {
      var list = emptyCells();
      if (!list.length) return;
      var p = list[Math.floor(Math.random() * list.length)];
      board[p.r][p.c] = (Math.random() < 0.9) ? 2 : 4;
    }

    function getRow(dir, i) {
      var row = [];
      for (var k = 0; k < N; k++) {
        var r, c;
        if (dir === 'left') { r = i; c = k; }
        else if (dir === 'right') { r = i; c = N - 1 - k; }
        else if (dir === 'up') { r = k; c = i; }
        else { r = N - 1 - k; c = i; }
        row.push(board[r][c]);
      }
      return row;
    }

    function setRow(dir, i, row) {
      for (var k = 0; k < N; k++) {
        var r, c;
        if (dir === 'left') { r = i; c = k; }
        else if (dir === 'right') { r = i; c = N - 1 - k; }
        else if (dir === 'up') { r = k; c = i; }
        else { r = N - 1 - k; c = i; }
        board[r][c] = row[k];
      }
    }

    function slide(row) {
      var arr = row.filter(function (v) { return v !== 0; });
      for (var i = 0; i < arr.length - 1; i++) {
        if (arr[i] === arr[i + 1]) {
          arr[i] *= 2;
          score += arr[i];
          arr.splice(i + 1, 1);
        }
      }
      while (arr.length < N) arr.push(0);
      return arr;
    }

    function same(a, b) {
      for (var i = 0; i < N; i++) {
        if (a[i] !== b[i]) return false;
      }
      return true;
    }

    function canMerge() {
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var v = board[r][c];
          if (c + 1 < N && board[r][c + 1] === v) return true;
          if (r + 1 < N && board[r + 1][c] === v) return true;
        }
      }
      return false;
    }

    function cellColor(v) {
      if (v === 0) return { bg: '#4a4a55', fg: '#fff' };
      return COLORS[v] || { bg: '#edc22e', fg: '#fff' };
    }

    function draw() {
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var cell = cells[r * N + c];
          var v = board[r][c];
          var col = cellColor(v);
          cell.style.background = col.bg;
          cell.style.color = col.fg;
          cell.textContent = v === 0 ? '' : v;
          cell.style.fontSize = v >= 1024 ? 20 : (v >= 128 ? 22 : 26);
        }
      }
      status.textContent = '得分：' + score + ' · 方向键 / 滑动合并相同数字到 2048';
    }

    function move(dir) {
      if (over) return;
      var moved = false;
      for (var i = 0; i < N; i++) {
        var row = getRow(dir, i);
        var ns = slide(row);
        if (!same(row, ns)) moved = true;
        setRow(dir, i, ns);
      }
      if (!moved) return;
      addRandom();
      draw();
      if (!won) {
        for (var r = 0; r < N; r++) {
          for (var c = 0; c < N; c++) {
            if (board[r][c] === 2048) {
              won = true;
              XH.toast('恭喜！合成 2048');
              return;
            }
          }
        }
      }
      if (emptyCells().length === 0 && !canMerge()) {
        over = true;
        XH.toast('无法移动，游戏结束 · 得分 ' + score, true);
      }
    }

    function reset() {
      for (var r = 0; r < N; r++) {
        board[r] = [];
        for (var c = 0; c < N; c++) board[r][c] = 0;
      }
      score = 0;
      over = false;
      won = false;
      addRandom();
      addRandom();
      draw();
    }

    function onKey(e) {
      var k = e.key;
      if (k === 'ArrowUp') { move('up'); e.preventDefault(); }
      else if (k === 'ArrowDown') { move('down'); e.preventDefault(); }
      else if (k === 'ArrowLeft') { move('left'); e.preventDefault(); }
      else if (k === 'ArrowRight') { move('right'); e.preventDefault(); }
    }

    var sx = 0, sy = 0;
    boardEl.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      sx = t.clientX; sy = t.clientY;
    }, { passive: true });
    boardEl.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    boardEl.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0];
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
      if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
      else move(dy > 0 ? 'down' : 'up');
    }, { passive: true });

    function cleanup() {
      document.removeEventListener('keydown', onKey);
    }

    document.addEventListener('keydown', onKey);
    window.GameCleanups.game2048 = cleanup;
    restart.onclick = function () { reset(); };
    build();
    reset();
  };
})();
