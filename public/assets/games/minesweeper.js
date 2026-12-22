// 扫雷 · 9×9 · 10 雷（左键翻开 / 右键或长按标旗）
(function () {
  window.GameModules = window.GameModules || {};
  var R = 9, C = 9, M = 10;
  var DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  var NUMCOL = ['', '#4a9de0', '#3fbf7f', '#e05c5c', '#8f6dff', '#e0a13c', '#4fd0c8', '#d06a8a', '#9aa0a8'];

  window.GameModules.minesweeper = function (container) {
    container.innerHTML = '';
    var board = [], rev = [], flag = [], cells = [], over = false, first = true;

    var wrap = document.createElement('div');
    wrap.style.textAlign = 'center';
    var status = document.createElement('div');
    status.className = 'hint';
    status.style.marginBottom = '8px';
    var boardEl = document.createElement('div');
    boardEl.style.cssText = 'display:inline-grid;grid-template-columns:repeat(' + C + ',34px);gap:2px;padding:6px;background:var(--card2);border-radius:10px;border:1px solid var(--line);touch-action:none;user-select:none;';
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

    function build() {
      boardEl.innerHTML = '';
      cells = [];
      for (var r = 0; r < R; r++) {
        board[r] = []; rev[r] = []; flag[r] = [];
        for (var c = 0; c < C; c++) {
          board[r][c] = 0; rev[r][c] = false; flag[r][c] = false;
          (function (r, c) {
            var cell = document.createElement('div');
            cell.style.cssText = 'width:34px;height:34px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;border-radius:4px;background:#3a3a44;cursor:pointer;';
            cell._lpDone = false;
            cell.addEventListener('click', function () {
              if (cell._lpDone) { cell._lpDone = false; return; }
              reveal(r, c);
            });
            cell.addEventListener('contextmenu', function (e) { e.preventDefault(); flagCell(r, c); });
            var lp = null;
            cell.addEventListener('touchstart', function () {
              lp = setTimeout(function () {
                cell._lpDone = true;
                flagCell(r, c);
                setTimeout(function () { cell._lpDone = false; }, 700);
              }, 450);
            }, { passive: true });
            cell.addEventListener('touchend', function () { if (lp) { clearTimeout(lp); lp = null; } });
            cell.addEventListener('touchmove', function () { if (lp) { clearTimeout(lp); lp = null; } }, { passive: true });
            cells.push(cell);
            boardEl.appendChild(cell);
          })(r, c);
        }
      }
    }

    function countAdj(r, c) {
      var n = 0;
      for (var i = 0; i < 8; i++) {
        var nr = r + DIRS[i][0], nc = c + DIRS[i][1];
        if (nr >= 0 && nr < R && nc >= 0 && nc < C && board[nr][nc] === -1) n++;
      }
      return n;
    }

    function placeMines(sr, sc) {
      var placed = 0;
      while (placed < M) {
        var r = Math.floor(Math.random() * R), c = Math.floor(Math.random() * C);
        if (board[r][c] === -1) continue;
        if (Math.abs(r - sr) <= 1 && Math.abs(c - sc) <= 1) continue;
        board[r][c] = -1;
        placed++;
      }
      for (var a = 0; a < R; a++) {
        for (var b = 0; b < C; b++) {
          if (board[a][b] === -1) continue;
          board[a][b] = countAdj(a, b);
        }
      }
    }

    function flood(r, c) {
      if (r < 0 || c < 0 || r >= R || c >= C) return;
      if (rev[r][c] || flag[r][c] || board[r][c] === -1) return;
      rev[r][c] = true;
      if (board[r][c] === 0) {
        for (var i = 0; i < 8; i++) flood(r + DIRS[i][0], c + DIRS[i][1]);
      }
    }

    function reveal(r, c) {
      if (over || rev[r][c] || flag[r][c]) return;
      if (first) { first = false; placeMines(r, c); }
      if (board[r][c] === -1) {
        rev[r][c] = true;
        over = true;
        showMines();
        draw();
        XH.toast('踩到雷了，游戏结束', true);
        return;
      }
      flood(r, c);
      draw();
      if (checkWin()) { over = true; XH.toast('恭喜！排雷成功'); }
    }

    function flagCell(r, c) {
      if (over || rev[r][c]) return;
      flag[r][c] = !flag[r][c];
      draw();
    }

    function showMines() {
      for (var r = 0; r < R; r++) {
        for (var c = 0; c < C; c++) {
          if (board[r][c] === -1) rev[r][c] = true;
        }
      }
    }

    function checkWin() {
      for (var r = 0; r < R; r++) {
        for (var c = 0; c < C; c++) {
          if (board[r][c] !== -1 && !rev[r][c]) return false;
        }
      }
      return true;
    }

    function draw() {
      var f = 0;
      for (var r = 0; r < R; r++) {
        for (var c = 0; c < C; c++) {
          if (flag[r][c]) f++;
          var cell = cells[r * C + c];
          if (flag[r][c]) {
            cell.textContent = '🚩';
            cell.style.background = '#2b4a66';
            cell.style.color = '#fff';
          } else if (rev[r][c]) {
            if (board[r][c] === -1) {
              cell.textContent = '💣';
              cell.style.background = '#5a2a2a';
              cell.style.color = '#fff';
            } else if (board[r][c] > 0) {
              cell.textContent = board[r][c];
              cell.style.background = '#2a2a33';
              cell.style.color = NUMCOL[board[r][c]];
            } else {
              cell.textContent = '';
              cell.style.background = '#26262e';
            }
          } else {
            cell.textContent = '';
            cell.style.background = '#3a3a44';
          }
        }
      }
      status.textContent = '剩余雷数：' + (M - f) + ' · 左键翻开 / 右键或长按标旗';
    }

    function reset() {
      over = false;
      first = true;
      build();
      draw();
    }

    restart.onclick = function () { reset(); };
    reset();
  };
})();
