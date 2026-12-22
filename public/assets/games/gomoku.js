// 五子棋 · 15×15 · 先五连获胜（双人同屏）
(function () {
  window.GameModules = window.GameModules || {};
  var N = 15;

  window.GameModules.gomoku = function (container) {
    container.innerHTML = '';
    var board = [], cells = [], over = false, turn = 1, moves = 0;

    var wrap = document.createElement('div');
    wrap.style.textAlign = 'center';
    var status = document.createElement('div');
    status.className = 'hint';
    status.style.marginBottom = '8px';
    var boardEl = document.createElement('div');
    boardEl.style.cssText = 'display:inline-grid;grid-template-columns:repeat(' + N + ',30px);gap:0;padding:6px;background:#c8a05a;border-radius:8px;border:2px solid #8a6a3a;touch-action:none;user-select:none;';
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
      for (var r = 0; r < N; r++) {
        board[r] = [];
        for (var c = 0; c < N; c++) {
          board[r][c] = 0;
          (function (r, c) {
            var cell = document.createElement('div');
            cell.style.cssText = 'width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:18px;line-height:1;background:' + ((r + c) % 2 === 0 ? '#e0c088' : '#d4b070') + ';cursor:pointer;';
            cell.addEventListener('click', function () { place(r, c); });
            cells.push(cell);
            boardEl.appendChild(cell);
          })(r, c);
        }
      }
    }

    function win(r, c) {
      var v = board[r][c];
      var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
      for (var i = 0; i < 4; i++) {
        var cnt = 1;
        var dr = dirs[i][0], dc = dirs[i][1];
        var nr = r + dr, nc = c + dc;
        while (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr][nc] === v) { cnt++; nr += dr; nc += dc; }
        nr = r - dr; nc = c - dc;
        while (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr][nc] === v) { cnt++; nr -= dr; nc -= dc; }
        if (cnt >= 5) return true;
      }
      return false;
    }

    function place(r, c) {
      if (over || board[r][c] !== 0) return;
      board[r][c] = turn;
      moves++;
      draw();
      if (win(r, c)) {
        over = true;
        XH.toast((turn === 1 ? '黑棋' : '白棋') + ' 五连，胜利！');
        return;
      }
      if (moves === N * N) { over = true; XH.toast('平局'); return; }
      turn = 3 - turn;
      status.textContent = '当前回合：' + (turn === 1 ? '黑棋 ●' : '白棋 ○') + ' · 黑先，先连成五子获胜';
    }

    function draw() {
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var cell = cells[r * N + c];
          cell.style.background = ((r + c) % 2 === 0 ? '#e0c088' : '#d4b070');
          cell.textContent = '';
          cell.style.textShadow = 'none';
          if (board[r][c] === 1) { cell.textContent = '●'; cell.style.color = '#111'; }
          else if (board[r][c] === 2) { cell.textContent = '○'; cell.style.color = '#fff'; cell.style.textShadow = '0 0 2px #333'; }
        }
      }
    }

    function reset() {
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) board[r][c] = 0;
      }
      over = false;
      turn = 1;
      moves = 0;
      status.textContent = '当前回合：黑棋 ● · 黑先，先连成五子获胜';
      draw();
    }

    restart.onclick = function () { reset(); };
    reset();
  };
})();
