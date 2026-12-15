// Entry point: wires the UI to the solver.

function runSolver() {
    const shapes = state.figures.map(extractShape).filter(Boolean);
    if (shapes.length !== FIGURE_COUNT) {
        alert(`Need exactly ${FIGURE_COUNT} figures`);
        return;
    }

    const result = solve(copyBoard(state.grid), shapes);
    if (!result.success) {
        showUnwinnable();
        return;
    }
    renderSteps(result.steps);
}

initPointerTracking();
createGrid();
renderFigures();
document.getElementById('solve-btn').addEventListener('click', runSolver);
