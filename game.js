// ── Config ──────────────────────────────────────────────────────────────────
const CONFIG = {
  DEFAULT_SECONDS: 60,   // change this to adjust default timer
  WORD_LENGTH: 5,
  MAX_ROWS: 6,
};

// ── State ────────────────────────────────────────────────────────────────────
let state = {
  running: false,
  secondsLeft: CONFIG.DEFAULT_SECONDS,
  totalSeconds: CONFIG.DEFAULT_SECONDS,
  score: 0,
  currentWord: '',
  currentRow: 0,
  currentCol: 0,
  tiles: [],        // 2D array [row][col] of tile elements
  guessedWords: new Set(),  // all words guessed this session (persists across words)
  solvedWords: [],          // words the user solved (for end screen)
  intervalId: null,
  boardLocked: false,
  currentGuess: '',
};

// ── DOM refs ─────────────────────────────────────────────────────────────────
const startScreen    = document.getElementById('start-screen');
const gameScreen     = document.getElementById('game-screen');
const endScreen      = document.getElementById('end-screen');
const scoreEl        = document.getElementById('score');
const timerEl        = document.getElementById('timer');
const boardEl        = document.getElementById('board');
const messageEl      = document.getElementById('message');
const finalScoreEl   = document.getElementById('final-score');
const endWordsEl     = document.getElementById('end-words');
const startBtn       = document.getElementById('start-btn');
const playAgainBtn   = document.getElementById('play-again-btn');
const skipBtn        = document.getElementById('skip-btn');

// ── Timer buttons ─────────────────────────────────────────────────────────────
document.querySelectorAll('.timer-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.timer-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    CONFIG.DEFAULT_SECONDS = parseInt(btn.dataset.seconds, 10);
  });
});

// ── Keyboard layout ───────────────────────────────────────────────────────────
const KB_ROWS = [
  ['q','w','e','r','t','y','u','i','o','p'],
  ['a','s','d','f','g','h','j','k','l'],
  ['Enter','z','x','c','v','b','n','m','Backspace'],
];

const keyEls = {}; // letter -> button element

function buildKeyboard() {
  KB_ROWS.forEach((row, i) => {
    const rowEl = document.getElementById(`kb-row-${i + 1}`);
    rowEl.innerHTML = '';
    row.forEach(key => {
      const btn = document.createElement('button');
      btn.className = 'key' + (key.length > 1 ? ' wide' : '');
      btn.textContent = key === 'Backspace' ? '⌫' : key;
      btn.dataset.key = key;
      btn.addEventListener('click', () => handleKey(key));
      if (key.length === 1) keyEls[key] = btn;
      rowEl.appendChild(btn);
    });
  });
}

// ── Board ─────────────────────────────────────────────────────────────────────
function buildBoard() {
  boardEl.innerHTML = '';
  state.tiles = [];
  for (let r = 0; r < CONFIG.MAX_ROWS; r++) {
    const row = document.createElement('div');
    row.className = 'tile-row';
    const rowTiles = [];
    for (let c = 0; c < CONFIG.WORD_LENGTH; c++) {
      const tile = document.createElement('div');
      tile.className = 'tile';
      row.appendChild(tile);
      rowTiles.push(tile);
    }
    boardEl.appendChild(row);
    state.tiles.push(rowTiles);
  }
}

// ── Game flow ─────────────────────────────────────────────────────────────────
function showScreen(name) {
  [startScreen, gameScreen, endScreen].forEach(s => s.classList.remove('active'));
  document.getElementById(`${name}-screen`).classList.add('active');
}

function startGame() {
  state.running      = true;
  state.score        = 0;
  state.currentRow   = 0;
  state.currentCol   = 0;
  state.currentGuess = '';
  state.guessedWords = new Set();
  state.solvedWords  = [];
  state.boardLocked  = false;
  state.secondsLeft  = CONFIG.DEFAULT_SECONDS;
  state.totalSeconds = CONFIG.DEFAULT_SECONDS;

  scoreEl.textContent = '0';
  updateTimerDisplay();
  buildKeyboard();
  buildBoard();
  resetKeyColors();
  clearMessage();
  pickNewWord();
  showScreen('game');
  startTimer();
}

function pickNewWord() {
  // Pick a random answer that hasn't been solved already this session
  const pool = ANSWERS.filter(w => !state.solvedWords.includes(w));
  if (pool.length === 0) {
    // Extremely unlikely, but handle it gracefully
    showMessage('Amazing — you solved every word!', true);
    endGame();
    return;
  }
  state.currentWord  = pool[Math.floor(Math.random() * pool.length)];
  state.currentRow   = 0;
  state.currentCol   = 0;
  state.currentGuess = '';
  state.boardLocked  = false;
  buildBoard();
  resetKeyColors();
  clearMessage();
}

function startTimer() {
  clearInterval(state.intervalId);
  state.intervalId = setInterval(() => {
    state.secondsLeft--;
    updateTimerDisplay();
    if (state.secondsLeft <= 0) {
      clearInterval(state.intervalId);
      endGame();
    }
  }, 1000);
}

function updateTimerDisplay() {
  const m = Math.floor(state.secondsLeft / 60);
  const s = state.secondsLeft % 60;
  timerEl.textContent = `${m}:${s.toString().padStart(2, '0')}`;
  timerEl.classList.toggle('warn',   state.secondsLeft <= 30 && state.secondsLeft > 10);
  timerEl.classList.toggle('danger', state.secondsLeft <= 10);
}

function endGame() {
  state.running = false;
  clearInterval(state.intervalId);
  finalScoreEl.textContent = state.score;

  if (state.solvedWords.length > 0) {
    endWordsEl.innerHTML =
      '<strong>Words you got:</strong><br>' +
      state.solvedWords.map(w => w.toUpperCase()).join(', ');
  } else {
    endWordsEl.innerHTML = '<span>No words solved — try again!</span>';
  }

  endWordsEl.innerHTML += `<br><br><span class="missed-word">The word was <strong>${state.currentWord.toUpperCase()}</strong></span>`;

  showScreen('end');
}

// ── Input handling ────────────────────────────────────────────────────────────
function handleKey(key) {
  if (!state.running || state.boardLocked) return;

  if (key === 'Enter') {
    submitGuess();
  } else if (key === 'Backspace') {
    deleteLetter();
  } else if (/^[a-zA-Z]$/.test(key)) {
    addLetter(key.toLowerCase());
  }
}

function addLetter(letter) {
  if (state.currentCol >= CONFIG.WORD_LENGTH) return;
  const tile = state.tiles[state.currentRow][state.currentCol];
  tile.textContent = letter.toUpperCase();
  tile.classList.add('filled');
  state.currentGuess += letter;
  state.currentCol++;
}

function deleteLetter() {
  if (state.currentCol === 0) return;
  state.currentCol--;
  state.currentGuess = state.currentGuess.slice(0, -1);
  const tile = state.tiles[state.currentRow][state.currentCol];
  tile.textContent = '';
  tile.classList.remove('filled');
}

function submitGuess() {
  const guess = state.currentGuess;

  if (guess.length < CONFIG.WORD_LENGTH) {
    showMessage('Not enough letters');
    shakeRow(state.currentRow);
    return;
  }

  // Validate word
  const allWords = new Set([...ANSWERS, ...VALID_GUESSES]);
  if (!allWords.has(guess)) {
    showMessage('Not in word list');
    shakeRow(state.currentRow);
    return;
  }

  // Check session-wide guess memory
  if (state.guessedWords.has(guess)) {
    showMessage('Already guessed this session');
    shakeRow(state.currentRow);
    return;
  }

  state.guessedWords.add(guess);

  const result = scoreGuess(guess, state.currentWord);
  revealRow(state.currentRow, result, guess, () => {
    updateKeyColors(guess, result);

    if (result.every(r => r === 'correct')) {
      // Correct!
      state.score++;
      scoreEl.textContent = state.score;
      state.solvedWords.push(state.currentWord);
      bounceTiles(state.currentRow, () => {
        if (state.running) {
          showMessage('+1  →  Next word!', true);
          setTimeout(() => {
            if (state.running) pickNewWord();
          }, 600);
        }
      });
    } else {
      state.currentRow++;
      state.currentCol   = 0;
      state.currentGuess = '';
      if (state.currentRow >= state.tiles.length) {
        addBoardRow();
      }
    }
  });
}

// Returns array of 'correct' | 'present' | 'absent' for each letter
function scoreGuess(guess, target) {
  const result   = Array(CONFIG.WORD_LENGTH).fill('absent');
  const tally    = {};

  // Count letters in target
  for (const ch of target) tally[ch] = (tally[ch] || 0) + 1;

  // First pass: correct
  for (let i = 0; i < CONFIG.WORD_LENGTH; i++) {
    if (guess[i] === target[i]) {
      result[i] = 'correct';
      tally[guess[i]]--;
    }
  }

  // Second pass: present
  for (let i = 0; i < CONFIG.WORD_LENGTH; i++) {
    if (result[i] === 'correct') continue;
    if (tally[guess[i]] > 0) {
      result[i] = 'present';
      tally[guess[i]]--;
    }
  }

  return result;
}

// ── Animations ────────────────────────────────────────────────────────────────
function revealRow(row, result, guess, onComplete) {
  result.forEach((res, i) => {
    const tile = state.tiles[row][i];
    tile.classList.add('revealed', res);
  });
  onComplete();
}

function shakeRow(row) {
  const rowEl = state.tiles[row][0].parentElement;
  rowEl.classList.add('shake');
  rowEl.addEventListener('animationend', () => rowEl.classList.remove('shake'), { once: true });
}

function bounceTiles(row, onComplete) {
  state.tiles[row].forEach((tile, i) => {
    setTimeout(() => {
      tile.classList.add('bounce');
      tile.addEventListener('animationend', () => tile.classList.remove('bounce'), { once: true });
      if (i === CONFIG.WORD_LENGTH - 1 && onComplete) setTimeout(onComplete, 250);
    }, i * 50);
  });
}

// ── Keyboard color state ──────────────────────────────────────────────────────
// Priority: correct > present > absent
const KEY_PRIORITY = { correct: 3, present: 2, absent: 1 };
const keyState = {}; // letter -> current best state

function resetKeyColors() {
  Object.keys(keyState).forEach(k => delete keyState[k]);
  Object.values(keyEls).forEach(btn => {
    btn.classList.remove('correct', 'present', 'absent');
  });
}

function updateKeyColors(guess, result) {
  guess.split('').forEach((letter, i) => {
    const newState = result[i];
    const current  = keyState[letter];
    if (!current || KEY_PRIORITY[newState] > KEY_PRIORITY[current]) {
      keyState[letter] = newState;
      if (keyEls[letter]) {
        keyEls[letter].classList.remove('correct', 'present', 'absent');
        keyEls[letter].classList.add(newState);
      }
    }
  });
}

// ── Messages ──────────────────────────────────────────────────────────────────
let msgTimeout;
function showMessage(text, persist = false, big = false) {
  clearTimeout(msgTimeout);
  messageEl.textContent = text;
  messageEl.classList.add('visible');
  messageEl.classList.toggle('big', big);
  if (!persist) {
    msgTimeout = setTimeout(clearMessage, 1800);
  }
}
function clearMessage() {
  messageEl.textContent = '';
  messageEl.classList.remove('visible', 'big');
}

// ── Physical keyboard ─────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Enter') {
    handleKey('Enter');
  } else if (e.key === 'Backspace') {
    handleKey('Backspace');
  } else if (/^[a-zA-Z]$/.test(e.key)) {
    handleKey(e.key.toLowerCase());
  }
});

function addBoardRow() {
  if (state.tiles.length >= CONFIG.MAX_ROWS) {
    boardEl.removeChild(boardEl.firstElementChild);
    state.tiles.shift();
    state.currentRow--;
  }
  const row = document.createElement('div');
  row.className = 'tile-row';
  const rowTiles = [];
  for (let c = 0; c < CONFIG.WORD_LENGTH; c++) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    row.appendChild(tile);
    rowTiles.push(tile);
  }
  boardEl.appendChild(row);
  state.tiles.push(rowTiles);
}

function skipWord() {
  if (!state.running) return;
  skipBtn.blur();
  showMessage(`${state.currentWord.toUpperCase()}  →  Skipped!`, false, true);
  setTimeout(() => { if (state.running) pickNewWord(); }, 1000);
}

// ── Button wiring ─────────────────────────────────────────────────────────────
startBtn.addEventListener('click', startGame);
playAgainBtn.addEventListener('click', () => showScreen('start'));
skipBtn.addEventListener('click', skipWord);

// ── Init ──────────────────────────────────────────────────────────────────────
buildKeyboard();
