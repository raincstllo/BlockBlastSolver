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
