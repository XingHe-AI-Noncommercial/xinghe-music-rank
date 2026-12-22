// 点灯（Lights Out）· 5×5 · 点一个翻转十字 · 全部熄灭获胜
(function () {
  window.GameModules = window.GameModules || {};
  var N = 5;

  window.GameModules.lights = function (container) {
    container.innerHTML = '';
    var board = [], cells = [], over = false, moves = 0;

    var wrap = document.createElement('div');
    wrap.style.textAlign = 'center';
    var status = document.createElement('div');
    status.className = 'hint';
    status.style.marginBottom = '8px';
    var boardEl = document.createElement('div');
    boardEl.style.cssText = 'display:inline-grid;grid-template-columns:repeat(' + N + ',54px);gap:4px;padding:8px;background:var(--card2);border-radius:10px;border:1px solid var(--line);touch-action:none;user-select:none;';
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

    function build() {
      boardEl.innerHTML = '';
      cells = [];
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          (function (r, c) {
            var cell = document.createElement('div');
            cell.style.cssText = 'width:54px;height:54px;display:flex;align-items:center;justify-content:center;border-radius:8px;cursor:pointer;transition:.15s;background:#2a2a33;';
            cell.addEventListener('click', function () { press(r, c); });
            cells.push(cell);
            boardEl.appendChild(cell);
          })(r, c);
        }
      }
    }

    function toggle(r, c) {
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      board[r][c] = 1 - board[r][c];
    }

    function cross(r, c) {
      toggle(r, c);
      toggle(r - 1, c);
      toggle(r + 1, c);
      toggle(r, c - 1);
      toggle(r, c + 1);
    }

    function press(r, c) {
      if (over) return;
      cross(r, c);
      moves++;
      draw();
      if (solved()) {
        over = true;
        XH.toast('全部熄灭，胜利！共 ' + moves + ' 步');
      }
    }

    function solved() {
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          if (board[r][c] === 1) return false;
        }
      }
      return true;
    }

    function newPuzzle() {
      for (var r = 0; r < N; r++) {
        board[r] = [];
        for (var c = 0; c < N; c++) board[r][c] = 0;
      }
      // 从全灭状态随机按压若干次，保证局面一定可解
      for (var i = 0; i < 18; i++) {
        var r = Math.floor(Math.random() * N), c = Math.floor(Math.random() * N);
        cross(r, c);
      }
      if (solved()) {
        for (var k = 0; k < N; k++) toggle(2, k);
      }
      moves = 0;
      over = false;
    }

    function draw() {
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var cell = cells[r * N + c];
          if (board[r][c] === 1) {
            cell.style.background = '#ffd75e';
            cell.style.boxShadow = '0 0 12px rgba(255,215,94,.55)';
            cell.textContent = '💡';
          } else {
            cell.style.background = '#2a2a33';
            cell.style.boxShadow = 'none';
            cell.textContent = '';
          }
        }
      }
    }

    function reset() {
      newPuzzle();
      status.textContent = '点击格子翻转十字，全部熄灭获胜 · 已走 ' + moves + ' 步';
      draw();
    }

    restart.onclick = function () { reset(); };
    reset();
  };
})();
