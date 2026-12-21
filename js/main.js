// Entry point: wires the UI to the solver.

function runSolver() {
    const shapes = state.figures.map(extractShape);
    if (shapes.every(s => !s)) {
        showNotice('Draw a piece', 'Draw at least one piece in Pieces, then tap Solve again.');
        selectPiece(0);
        revealSolution();
        return;
    }

    const result = solve(copyBoard(state.grid), shapes);
    if (result.success) renderSteps(result.steps, shapes, continueFrom);
    else showUnwinnable();
    revealSolution();
}

// The solution sits at the bottom; scroll to it unless its heading is already in view.
function revealSolution() {
    const title = document.getElementById('solution-title');
    const top = title.getBoundingClientRect().top;
    if (top >= 0 && top < window.innerHeight - 160) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    title.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

// Loads the board left after the last step so the next round starts from it.
function continueFrom(finalBoard) {
    finalBoard.forEach((row, r) => { state.grid[r] = [...row]; });
    createGrid();
    state.figures = Array.from({ length: FIGURE_COUNT }, createEmptyFigure);
    renderFigures();
    selectPiece(0);
    showEmptySolution();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('board-title').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

// Loads an image file into raw pixels, scaled down so reading stays fast on phones.
async function loadImagePixels(file) {
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const scale = Math.min(1, 900 / img.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
    } finally {
        URL.revokeObjectURL(url);
    }
}

function setUploadStatus(text, kind = '') {
    const el = document.getElementById('upload-status');
    el.textContent = text;
    el.className = `upload-status ${kind}`.trim();
}

async function importScreenshot(file) {
    const btn = document.getElementById('upload-btn');
    btn.disabled = true;
    btn.textContent = 'Reading screenshot…';
    try {
        const result = readScreenshot(await loadImagePixels(file));
        if (!result.ok) {
            setUploadStatus('Couldn’t find the board. Use a full screenshot of the game with nothing covering the board.', 'error');
            return;
        }
        result.grid.forEach((row, r) => { state.grid[r] = [...row]; });
        createGrid();
        state.figures = result.figures;
        renderFigures();
        const firstDrawn = result.figures.findIndex(f => f.some(row => row.some(Boolean)));
        selectPiece(Math.max(0, firstDrawn));
        showEmptySolution();
        if (result.unsure) setUploadStatus('This style was hard to read. Check the board and pieces closely, fix any cells, then tap Solve.', 'warn');
        else setUploadStatus('Done. Check the board and pieces match your game, then tap Solve.', 'ok');
    } catch {
        setUploadStatus('Couldn’t open that image. Try another screenshot.', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Upload screenshot';
    }
}

function clearBoard() {
    state.grid.forEach(row => row.fill(0));
    createGrid();
}

function resetAll() {
    clearBoard();
    state.figures = Array.from({ length: FIGURE_COUNT }, createEmptyFigure);
    state.activePiece = 0;
    renderFigures();
    showEmptySolution();
}

initPointerTracking();
createGrid();
renderFigures();
showEmptySolution();
document.getElementById('solve-btn').addEventListener('click', runSolver);
document.getElementById('clear-board').addEventListener('click', clearBoard);
document.getElementById('reset-all').addEventListener('click', resetAll);
document.getElementById('upload-btn').addEventListener('click', () => document.getElementById('upload-input').click());
document.getElementById('upload-input').addEventListener('change', e => {
    const file = e.target.files[0];
    e.target.value = ''; // so picking the same file again still triggers
    if (file) importScreenshot(file);
});
