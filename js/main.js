// Entry point: wires the UI to the solver.

function runSolver() {
    const shapes = state.figures.map(extractShape);
    const missing = shapes.map((s, i) => (s ? null : i + 1)).filter(Boolean);
    if (missing.length) {
        const which = missing.length > 1
            ? `Pieces ${missing.slice(0, -1).join(', ')} and ${missing.at(-1)} are empty.`
            : `Piece ${missing[0]} is empty.`;
        showNotice('Draw all three pieces', `${which} Draw them in Pieces, then tap Solve again.`);
        selectPiece(missing[0] - 1);
        revealSolution();
        return;
    }

    const result = solve(copyBoard(state.grid), shapes);
    if (result.success) renderSteps(result.steps, shapes);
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
