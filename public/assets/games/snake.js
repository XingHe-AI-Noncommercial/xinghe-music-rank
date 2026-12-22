// 贪吃蛇 · 方向键 + 手机滑动 · 吃食物变长
(function () {
  window.GameModules = window.GameModules || {};
  window.GameCleanups = window.GameCleanups || {};
  var COLS = 20, ROWS = 20, CELL = 20, SPEED = 160;

  window.GameModules.snake = function (container) {
    container.innerHTML = '';
    var snake = [], dir, nextDir, food, score, running = false, over = false, timer = null;

    var wrap = document.createElement('div');
    wrap.style.textAlign = 'center';
    var status = document.createElement('div');
    status.className = 'hint';
    status.style.marginBottom = '8px';
    var boardEl = document.createElement('div');
    boardEl.style.cssText = 'display:inline-grid;grid-template-columns:repeat(' + COLS + ',' + CELL + 'px);gap:1px;padding:4px;background:#16251a;border-radius:8px;border:1px solid #2a4a30;touch-action:none;user-select:none;';
    var cells = [];
    var btnWrap = document.createElement('div');
    btnWrap.className = 'row';
    btnWrap.style.cssText = 'justify-content:center;margin-top:10px;';
    var restart = document.createElement('button');
    restart.className = 'btn';
    restart.textContent = '开始 / 重开';
    btnWrap.appendChild(restart);
    wrap.appendChild(status);
    wrap.appendChild(boardEl);
    wrap.appendChild(btnWrap);
    container.appendChild(wrap);
    wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function build() {
      boardEl.innerHTML = '';
      cells = [];
      for (var i = 0; i < COLS * ROWS; i++) {
        var cell = document.createElement('div');
        cell.style.cssText = 'width:' + CELL + 'px;height:' + CELL + 'px;background:#1d2f22;';
        cells.push(cell);
        boardEl.appendChild(cell);
      }
    }

    function idx(r, c) { return r * COLS + c; }

    function onSnake(pos) {
      for (var i = 0; i < snake.length; i++) {
        if (snake[i].r === pos.r && snake[i].c === pos.c) return true;
      }
      return false;
    }

    function placeFood() {
      do {
        food = { r: Math.floor(Math.random() * ROWS), c: Math.floor(Math.random() * COLS) };
      } while (onSnake(food));
    }

    function draw() {
      for (var i = 0; i < cells.length; i++) cells[i].style.background = '#1d2f22';
      for (var k = 0; k < snake.length; k++) {
        cells[idx(snake[k].r, snake[k].c)].style.background = '#4fd06a';
      }
      if (food) cells[idx(food.r, food.c)].style.background = '#e05c5c';
      status.textContent = '得分：' + score + ' · 方向键 / 手机滑动控制 · 吃食物变长';
    }

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null; }
    }

    function reset() {
      stopTimer();
      snake = [{ r: 10, c: 5 }, { r: 10, c: 4 }, { r: 10, c: 3 }];
      dir = { r: 0, c: 1 };
      nextDir = { r: 0, c: 1 };
      score = 0;
      over = false;
      running = true;
      placeFood();
      draw();
      stopTimer();
      timer = setInterval(step, SPEED);
    }

    function setDir(r, c) {
      if (over || !running) return;
      if (r === -dir.r && c === -dir.c) return; // 不能直接掉头
      nextDir = { r: r, c: c };
    }

    function step() {
      if (over || !running) return;
      dir = nextDir;
      var head = { r: snake[0].r + dir.r, c: snake[0].c + dir.c };
      if (head.r < 0 || head.r >= ROWS || head.c < 0 || head.c >= COLS) { gameOver('撞墙了'); return; }
      var tail = snake[snake.length - 1];
      if (onSnake(head) && !(head.r === tail.r && head.c === tail.c)) { gameOver('撞到自己了'); return; }
      snake.unshift(head);
      if (head.r === food.r && head.c === food.c) {
        score++;
        placeFood();
      } else {
        snake.pop();
      }
      draw();
    }

    function gameOver(msg) {
      over = true;
      running = false;
      stopTimer();
      XH.toast(msg + '，得分 ' + score, true);
      draw();
    }

    function onKey(e) {
      var k = e.key;
      if (k === 'ArrowUp') { setDir(-1, 0); e.preventDefault(); }
      else if (k === 'ArrowDown') { setDir(1, 0); e.preventDefault(); }
      else if (k === 'ArrowLeft') { setDir(0, -1); e.preventDefault(); }
      else if (k === 'ArrowRight') { setDir(0, 1); e.preventDefault(); }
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
      if (Math.abs(dx) > Math.abs(dy)) { if (dx > 0) setDir(0, 1); else setDir(0, -1); }
      else { if (dy > 0) setDir(1, 0); else setDir(-1, 0); }
    }, { passive: true });

    function cleanup() {
      stopTimer();
      document.removeEventListener('keydown', onKey);
    }

    document.addEventListener('keydown', onKey);
    window.GameCleanups.snake = cleanup;
    restart.onclick = function () { reset(); };
    build();
    reset();
  };
})();
