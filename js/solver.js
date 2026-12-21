// Pure solver logic: no DOM access.

function createEmptyFigure() {
    return Array.from({ length: FIGURE_SIZE }, () => Array(FIGURE_SIZE).fill(0));
}

function copyBoard(board) {
    return board.map(row => [...row]);
}

// Trim a figure down to the bounding box of its filled cells.
function extractShape(fig) {
    let minR = FIGURE_SIZE, maxR = 0, minC = FIGURE_SIZE, maxC = 0, found = false;

    for (let r = 0; r < FIGURE_SIZE; r++) {
        for (let c = 0; c < FIGURE_SIZE; c++) {
            if (!fig[r][c]) continue;
            found = true;
            minR = Math.min(minR, r); maxR = Math.max(maxR, r);
            minC = Math.min(minC, c); maxC = Math.max(maxC, c);
        }
    }
    if (!found) return null;

    const shape = [];
    for (let r = minR; r <= maxR; r++) {
        const row = [];
        for (let c = minC; c <= maxC; c++) row.push(fig[r][c]);
        shape.push(row);
    }
    return shape;
}

function canPlace(board, piece, r, c) {
    for (let i = 0; i < piece.length; i++) {
        for (let j = 0; j < piece[i].length; j++) {
            if (!piece[i][j]) continue;
            const nr = r + i, nc = c + j;
            if (nr >= ROWS || nc >= COLS || board[nr][nc]) return false;
        }
    }
    return true;
}

function isColumnFull(board, c) {
    for (let r = 0; r < ROWS; r++) if (!board[r][c]) return false;
    return true;
}

function detectClears(board) {
    const rows = [], cols = [];
    for (let r = 0; r < ROWS; r++) if (board[r].every(x => x)) rows.push(r);
    for (let c = 0; c < COLS; c++) if (isColumnFull(board, c)) cols.push(c);
    return { rows, cols };
}

function clearLines(board) {
    for (let r = 0; r < ROWS; r++) if (board[r].every(x => x)) board[r].fill(0);
    for (let c = 0; c < COLS; c++) {
        if (isColumnFull(board, c)) for (let r = 0; r < ROWS; r++) board[r][c] = 0;
    }
}

// Places a piece on the board (mutates it) and clears any full lines.
function placePiece(board, piece, r, c) {
    const placedCells = [];
    for (let i = 0; i < piece.length; i++) {
        for (let j = 0; j < piece[i].length; j++) {
            if (!piece[i][j]) continue;
            board[r + i][c + j] = 1;
            placedCells.push([r + i, c + j]);
        }
    }
    const clears = detectClears(board);
    clearLines(board);
    return { placedCells, clears };
}

// Search every order of the pieces and every placement, and keep the best result.
// Boards are stored as one 8-bit mask per row (bit c = column c filled).
const FULL_ROW = (1 << COLS) - 1;

function popcount(x) {
    let n = 0;
    while (x) { x &= x - 1; n++; }
    return n;
}

function toRowMasks(board) {
    return board.map(row => row.reduce((m, v, c) => (v ? m | (1 << c) : m), 0));
}

function shapeMasks(shape) {
    return {
        rows: shape.map(row => row.reduce((m, v, c) => (v ? m | (1 << c) : m), 0)),
        height: shape.length,
        width: shape[0].length,
        key: shape.map(row => row.join('')).join('/'),
    };
}

// Places a piece at (r, c) if it fits. Returns the new rows and lines cleared, or null.
function placeMasks(rows, piece, r, c) {
    const next = rows.slice();
    for (let i = 0; i < piece.height; i++) {
        const bits = piece.rows[i] << c;
        if (next[r + i] & bits) return null;
        next[r + i] |= bits;
    }
    let fullCols = FULL_ROW, fullRows = 0;
    for (let i = 0; i < ROWS; i++) {
        fullCols &= next[i];
        if (next[i] === FULL_ROW) fullRows++;
    }
    if (fullRows || fullCols) {
        for (let i = 0; i < ROWS; i++) next[i] = next[i] === FULL_ROW ? 0 : next[i] & ~fullCols;
    }
    return { rows: next, lines: fullRows + popcount(fullCols) };
}

// How playable the board is for the next set of pieces: higher is better.
function boardQuality(rows) {
    let empty = 0, isolated = 0, edges = 0, fitsSquare = 0, fitsLong = 0;
    const open = rows.map(m => ~m & FULL_ROW);
    for (let r = 0; r < ROWS; r++) {
        const e = open[r];
        empty += popcount(e);
        const neighbors = ((e << 1) | (e >> 1) | (r > 0 ? open[r - 1] : 0) | (r < ROWS - 1 ? open[r + 1] : 0)) & FULL_ROW;
        isolated += popcount(e & ~neighbors);
        edges += popcount((rows[r] ^ (rows[r] >> 1)) & (FULL_ROW >> 1));
        if (r < ROWS - 1) edges += popcount(rows[r] ^ rows[r + 1]);
        if (r < ROWS - 2) {
            const run3 = (rr) => open[rr] & (open[rr] >> 1) & (open[rr] >> 2);
            if (run3(r) & run3(r + 1) & run3(r + 2)) fitsSquare = 1;
        }
        if (e & (e >> 1) & (e >> 2) & (e >> 3) & (e >> 4)) fitsLong = 1;
    }
    for (let c = 0; c < COLS && !fitsLong; c++) {
        let run = 0;
        for (let r = 0; r < ROWS; r++) {
            run = open[r] & (1 << c) ? run + 1 : 0;
            if (run >= 5) { fitsLong = 1; break; }
        }
    }
    return empty - 2 * edges - 12 * isolated + 15 * fitsSquare + 8 * fitsLong;
}

// Compare results: most lines cleared, then most clears done together, then best board left.
function isBetter(a, b) {
    if (!b) return true;
    if (a.lines !== b.lines) return a.lines > b.lines;
    if (a.combo !== b.combo) return a.combo > b.combo;
    return a.quality > b.quality;
}

function searchBest(rows, pieces, remaining, lines, combo) {
    if (!remaining.length) return { lines, combo, quality: boardQuality(rows), moves: [] };

    let best = null;
    const tried = new Set();
    for (const idx of remaining) {
        const piece = pieces[idx];
        if (tried.has(piece.key)) continue; // identical pieces give identical results
        tried.add(piece.key);
        const rest = remaining.filter(x => x !== idx);

        for (let r = 0; r + piece.height <= ROWS; r++) {
            for (let c = 0; c + piece.width <= COLS; c++) {
                const placed = placeMasks(rows, piece, r, c);
                if (!placed) continue;
                const n = placed.lines;
                const result = searchBest(placed.rows, pieces, rest, lines + n, combo + (n > 1 ? n * n : 0));
                if (result && isBetter(result, best)) {
                    best = { ...result, moves: [{ piece: idx, r, c }, ...result.moves] };
                }
            }
        }
    }
    return best;
}

// Finds the best order and placement of the drawn pieces. Empty pieces (null) are skipped.
function solve(board, shapes) {
    const pieces = shapes.map(s => (s ? shapeMasks(s) : null));
    const drawn = shapes.map((s, i) => (s ? i : -1)).filter(i => i >= 0);
    const best = searchBest(toRowMasks(board), pieces, drawn, 0, 0);
    if (!best) return { success: false };

    // Replay the winning moves on the full board to build the steps shown in the UI.
    let current = copyBoard(board);
    const steps = best.moves.map(({ piece, r, c }) => {
        current = copyBoard(current);
        const { placedCells, clears } = placePiece(current, shapes[piece], r, c);
        return { piece, board: current, placedCells, clears };
    });
    return { success: true, steps, lines: best.lines };
}
