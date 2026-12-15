// DOM rendering and click-and-drag painting.

const state = {
    grid: [],
    figures: Array.from({ length: FIGURE_COUNT }, createEmptyFigure),
    isMouseDown: false,
    drawMode: null, // true = fill, false = erase, null = not drawing
};

function initPointerTracking() {
    document.addEventListener('mousedown', () => { state.isMouseDown = true; });
    document.addEventListener('mouseup', () => {
        state.isMouseDown = false;
        state.drawMode = null;
    });
}

function createGrid() {
    const el = document.getElementById('grid');
    for (let r = 0; r < ROWS; r++) {
        state.grid[r] = [];
        for (let c = 0; c < COLS; c++) {
            state.grid[r][c] = 0;
            const cell = document.createElement('div');
            cell.className = 'cell';
            cell.addEventListener('mousedown', () => {
                state.drawMode = state.grid[r][c] === 0; // decide fill or erase
                state.grid[r][c] = state.drawMode ? 1 : 0;
                cell.classList.toggle('filled', state.drawMode);
            });
            cell.addEventListener('mouseenter', () => {
                if (state.isMouseDown && state.drawMode !== null) {
                    state.grid[r][c] = state.drawMode ? 1 : 0;
                    cell.classList.toggle('filled', state.drawMode);
                }
            });
            el.appendChild(cell);
        }
    }
}

function renderFigures() {
    const wrap = document.getElementById('figures');
    wrap.innerHTML = '';

    state.figures.forEach(fig => {
        const box = document.createElement('div');
        const g = document.createElement('div');
        g.className = 'figure';

        for (let r = 0; r < FIGURE_SIZE; r++) {
            for (let c = 0; c < FIGURE_SIZE; c++) {
                const cell = document.createElement('div');
                cell.className = 'fcell';
                if (fig[r][c]) cell.classList.add('on');
                cell.addEventListener('mousedown', () => {
                    state.drawMode = fig[r][c] === 0;
                    fig[r][c] = state.drawMode ? 1 : 0;
                    cell.classList.toggle('on', state.drawMode);
                });
                cell.addEventListener('mouseenter', () => {
                    if (state.isMouseDown && state.drawMode !== null) {
                        fig[r][c] = state.drawMode ? 1 : 0;
                        cell.classList.toggle('on', state.drawMode);
                    }
                });
                g.appendChild(cell);
            }
        }
        box.appendChild(g);
        wrap.appendChild(box);
    });
}

function renderSteps(steps) {
    const container = document.getElementById('solution');
    container.innerHTML = '';

    steps.forEach((s, i) => {
        const div = document.createElement('div');
        div.className = 'step';
        div.innerHTML = `<b>Step ${i + 1}</b>`;

        const g = document.createElement('div');
        g.className = 'grid';

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                if (s.board[r][c]) cell.classList.add('filled');
                if (s.placedCells.some(([pr, pc]) => pr === r && pc === c)) cell.classList.add('placed');
                if (s.clears.rows.includes(r) || s.clears.cols.includes(c)) cell.classList.add('clear');
                g.appendChild(cell);
            }
        }

        div.appendChild(g);
        container.appendChild(div);
    });
}

function showUnwinnable() {
    document.getElementById('solution').innerHTML = '<b>Not winnable</b>';
}
