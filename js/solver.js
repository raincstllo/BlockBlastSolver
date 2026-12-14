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

// Depth-first search for an order-preserving placement of every piece.
function solve(board, pieces, step = 0) {
    if (step === pieces.length) return { success: true, steps: [] };

    const piece = pieces[step];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!canPlace(board, piece, r, c)) continue;

            const nextBoard = copyBoard(board);
            const { placedCells, clears } = placePiece(nextBoard, piece, r, c);
            const next = solve(nextBoard, pieces, step + 1);
            if (next.success) {
                return {
                    success: true,
                    steps: [{ board: nextBoard, placedCells, clears }, ...next.steps],
                };
            }
        }
    }
    return { success: false };
}
