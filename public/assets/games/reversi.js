// 黑白棋（奥赛罗）· 8×8 · 标准规则 · 双人
(function () {
  window.GameModules = window.GameModules || {};
  var N = 8;
  var DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

  window.GameModules.reversi = function (container) {
    container.innerHTML = '';
    var board = [], cells = [], over = false, turn = 1; // 1 黑先手，2 白

    var wrap = document.createElement('div');
    wrap.style.textAlign = 'center';
    var status = document.createElement('div');
    status.className = 'hint';
    status.style.marginBottom = '8px';
    var boardEl = document.createElement('div');
    boardEl.style.cssText = 'display:inline-grid;grid-template-columns:repeat(' + N + ',44px);gap:2px;padding:6px;background:#1f6f4f;border-radius:8px;border:2px solid #14503a;touch-action:none;user-select:none;';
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

    function initBoard() {
      for (var r = 0; r < N; r++) {
        board[r] = [];
        for (var c = 0; c < N; c++) board[r][c] = 0;
      }
      board[3][3] = 2; board[3][4] = 1;
      board[4][3] = 1; board[4][4] = 2;
    }

    function build() {
      boardEl.innerHTML = '';
      cells = [];
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          (function (r, c) {
            var cell = document.createElement('div');
            cell.style.cssText = 'width:44px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:4px;background:#2f8f68;cursor:pointer;';
            cell.addEventListener('click', function () { play(r, c); });
            cells.push(cell);
            boardEl.appendChild(cell);
          })(r, c);
        }
      }
    }

    function dirFlips(r, c, dr, dc, p) {
      var opp = 3 - p, nr = r + dr, nc = c + dc, flips = [];
      while (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr][nc] === opp) {
        flips.push([nr, nc]);
        nr += dr; nc += dc;
      }
      if (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr][nc] === p) return flips;
      return [];
    }

    function legalMoves(p) {
      var moves = [];
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          if (board[r][c] !== 0) continue;
          for (var i = 0; i < 8; i++) {
            var f = dirFlips(r, c, DIRS[i][0], DIRS[i][1], p);
            if (f.length) { moves.push([r, c]); break; }
          }
        }
      }
      return moves;
    }

    function play(r, c) {
      if (over) return;
      var moves = legalMoves(turn);
      var ok = false;
      for (var i = 0; i < moves.length; i++) {
        if (moves[i][0] === r && moves[i][1] === c) { ok = true; break; }
      }
      if (!ok) { XH.toast('此处不能落子', true); return; }
      board[r][c] = turn;
      for (var k = 0; k < 8; k++) {
        var f = dirFlips(r, c, DIRS[k][0], DIRS[k][1], turn);
        for (var j = 0; j < f.length; j++) board[f[j][0]][f[j][1]] = turn;
      }
      turn = 3 - turn;
      draw();
      next();
    }

    function next() {
      var moves = legalMoves(turn);
      if (moves.length === 0) {
        var other = 3 - turn;
        if (legalMoves(other).length === 0) { gameOver(); return; }
        XH.toast((turn === 1 ? '黑棋' : '白棋') + ' 无法落子，跳过');
        turn = other;
        draw();
      }
      status.textContent = '当前回合：' + (turn === 1 ? '黑棋 ●' : '白棋 ○') + ' · 黑先，夹住对方棋子即可翻转';
    }

    function gameOver() {
      over = true;
      var b = 0, w = 0;
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          if (board[r][c] === 1) b++;
          else if (board[r][c] === 2) w++;
        }
      }
      status.textContent = '终局：黑 ' + b + ' · 白 ' + w;
      XH.toast(b > w ? '黑棋胜 ' + b + ':' + w : (w > b ? '白棋胜 ' + w + ':' + b : '平局 ' + b + ':' + w));
    }

    function draw() {
      var moves = legalMoves(turn);
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var cell = cells[r * N + c];
          cell.innerHTML = '';
          if (board[r][c] === 1) {
            cell.style.background = '#111';
            cell.style.borderRadius = '50%';
            cell.style.border = '2px solid #000';
          } else if (board[r][c] === 2) {
            cell.style.background = '#fff';
            cell.style.borderRadius = '50%';
            cell.style.border = '2px solid #9aa';
          } else {
            cell.style.borderRadius = '4px';
            cell.style.border = 'none';
            var lm = false;
            for (var i = 0; i < moves.length; i++) {
              if (moves[i][0] === r && moves[i][1] === c) { lm = true; break; }
            }
            if (lm) {
              cell.style.background = '#3fae8a';
              cell.textContent = '·';
              cell.style.color = 'rgba(255,255,255,.8)';
            } else {
              cell.style.background = '#2f8f68';
            }
          }
        }
      }
    }

    function reset() {
      initBoard();
      over = false;
      turn = 1;
      status.textContent = '当前回合：黑棋 ● · 黑先，夹住对方棋子即可翻转';
      draw();
    }

    restart.onclick = function () { reset(); };
    reset();
  };
})();
