// DOM rendering and tap/drag painting (mouse, touch and pen).

const state = {
    grid: Array.from({ length: ROWS }, () => Array(COLS).fill(0)),
    figures: Array.from({ length: FIGURE_COUNT }, createEmptyFigure),
    activePiece: 0, // which piece editor is shown on phones
    drawMode: null, // true = fill, false = erase, null = not drawing
    activeMatrix: null, // matrix being painted, so a drag stays on one grid
};

// Each paintable cell element maps to its paint function.
const painters = new WeakMap();

function initPointerTracking() {
    // Touch input captures the pointer on the first cell, so drags are
    // tracked at document level and resolved with elementFromPoint.
    document.addEventListener('pointermove', e => {
        if (state.drawMode === null) return;
        const target = document.elementFromPoint(e.clientX, e.clientY);
        const paint = target && painters.get(target);
        if (paint) paint();
    });
    const stop = () => {
        state.drawMode = null;
        state.activeMatrix = null;
    };
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
}

// Makes a cell paintable: press toggles it, dragging applies the same mode.
function makePaintable(el, matrix, r, c, onClass, onChange) {
    const set = value => {
        if (Boolean(matrix[r][c]) === value) return;
        matrix[r][c] = value ? 1 : 0;
        el.classList.toggle(onClass, value);
        el.setAttribute('aria-pressed', String(value));
        if (onChange) onChange();
    };

    painters.set(el, () => {
        if (state.activeMatrix === matrix) set(state.drawMode);
    });

    el.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
        state.drawMode = matrix[r][c] === 0;
        state.activeMatrix = matrix;
        set(state.drawMode);
    });

    // Keyboard activation (Enter/Space) arrives as a click with detail 0.
    el.addEventListener('click', e => {
        if (e.detail === 0) set(matrix[r][c] === 0);
    });

    el.setAttribute('aria-pressed', String(Boolean(matrix[r][c])));
}

// Arrow-key movement within one grid of cell buttons (roving tabindex).
function enableArrowKeys(cells, cols) {
    cells.forEach((cell, i) => {
        cell.tabIndex = i === 0 ? 0 : -1;
        cell.addEventListener('keydown', e => {
            const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
            if (!(e.key in moves)) return;
            const next = i + moves[e.key];
            const sameRow = Math.floor(next / cols) === Math.floor(i / cols);
            if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !sameRow) return;
            if (next < 0 || next >= cells.length) return;
            e.preventDefault();
            cell.tabIndex = -1;
            cells[next].tabIndex = 0;
            cells[next].focus();
        });
    });
}

function createCellButton(label) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cell';
    cell.setAttribute('aria-label', label);
    return cell;
}

function createGrid() {
    const el = document.getElementById('grid');
    el.innerHTML = '';
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const cell = createCellButton(`Row ${r + 1}, column ${c + 1}`);
            if (state.grid[r][c]) cell.classList.add('filled');
            makePaintable(cell, state.grid, r, c, 'filled');
            cells.push(cell);
            el.appendChild(cell);
        }
    }
    enableArrowKeys(cells, COLS);
}

// Small 5x5 thumbnail of a piece, used in the segmented control.
function fillPreview(preview, fig) {
    preview.innerHTML = '';
    for (let r = 0; r < FIGURE_SIZE; r++) {
        for (let c = 0; c < FIGURE_SIZE; c++) {
            const dot = document.createElement('i');
            if (fig[r][c]) dot.className = 'on';
            preview.appendChild(dot);
        }
    }
}

function selectPiece(i, focus = false) {
    state.activePiece = i;
    document.querySelectorAll('.seg').forEach((tab, t) => {
        tab.setAttribute('aria-selected', String(t === i));
        tab.tabIndex = t === i ? 0 : -1;
        if (t === i && focus) tab.focus();
    });
    document.querySelectorAll('.piece').forEach((panel, p) => { panel.hidden = p !== i; });
}

function renderFigures() {
    const tabs = document.getElementById('piece-tabs');
    const wrap = document.getElementById('figures');
    tabs.innerHTML = '';
    wrap.innerHTML = '';

    state.figures.forEach((fig, i) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'seg';
        tab.id = `piece-tab-${i}`;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', `piece-panel-${i}`);
        const preview = document.createElement('span');
        preview.className = 'seg-preview';
        preview.setAttribute('aria-hidden', 'true');
        fillPreview(preview, fig);
        tab.append(preview, document.createTextNode(`Piece ${i + 1}`));
        tab.addEventListener('click', () => selectPiece(i));
        tab.addEventListener('keydown', e => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!step) return;
            e.preventDefault();
            selectPiece((i + step + FIGURE_COUNT) % FIGURE_COUNT, true);
        });
        tabs.appendChild(tab);

        const box = document.createElement('div');
        box.className = 'piece';
        box.id = `piece-panel-${i}`;
        box.setAttribute('role', 'tabpanel');
        box.setAttribute('aria-labelledby', tab.id);

        const head = document.createElement('div');
        head.className = 'piece-head';
        const label = document.createElement('span');
        label.className = 'piece-label';
        label.textContent = `Piece ${i + 1}`;
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'link-btn';
        clear.textContent = 'Clear';
        clear.setAttribute('aria-label', `Clear piece ${i + 1}`);
        clear.addEventListener('click', () => {
            state.figures[i] = createEmptyFigure();
            renderFigures();
        });
        head.append(label, clear);

        const g = document.createElement('div');
        g.className = 'piece-grid';
        g.style.setProperty('--size', FIGURE_SIZE);
        g.setAttribute('role', 'group');
        g.setAttribute('aria-label', `Piece ${i + 1}, tap cells to draw it`);

        const cells = [];
        for (let r = 0; r < FIGURE_SIZE; r++) {
            for (let c = 0; c < FIGURE_SIZE; c++) {
                const cell = createCellButton(`Piece ${i + 1}, row ${r + 1}, column ${c + 1}`);
                if (fig[r][c]) cell.classList.add('on');
                makePaintable(cell, fig, r, c, 'on', () => fillPreview(preview, fig));
                cells.push(cell);
                g.appendChild(cell);
            }
        }
        enableArrowKeys(cells, FIGURE_SIZE);

        box.append(head, g);
        wrap.appendChild(box);
    });

    selectPiece(state.activePiece);
}

function describeClears(clears) {
    const n = clears.rows.length + clears.cols.length;
    if (!n) return null;
    return n === 1 ? 'Clears 1 line' : `Clears ${n} lines`;
}

function renderSteps(steps, shapes, onContinue) {
    const container = document.getElementById('solution');
    container.innerHTML = '';

    const list = document.createElement('ol');
    list.className = 'steps';

    steps.forEach((s, i) => {
        const placed = new Set(s.placedCells.map(([r, c]) => `${r},${c}`));
        const isCleared = (r, c) => s.clears.rows.includes(r) || s.clears.cols.includes(c);
        const clearsText = describeClears(s.clears);

        const item = document.createElement('li');
        item.className = 'step';
        item.style.animationDelay = `${i * 60}ms`;

        const head = document.createElement('div');
        head.className = 'step-head';

        const num = document.createElement('span');
        num.className = 'step-num';
        num.textContent = i + 1;

        const text = document.createElement('div');
        text.className = 'step-text';
        const title = document.createElement('span');
        title.className = 'step-title';
        title.textContent = `Place piece ${s.piece + 1}`;
        const sub = document.createElement('span');
        sub.className = clearsText ? 'step-sub clears' : 'step-sub';
        sub.textContent = clearsText || 'No lines cleared';
        text.append(title, sub);

        const shape = shapes[s.piece];
        const thumb = document.createElement('span');
        thumb.className = 'step-shape';
        thumb.setAttribute('aria-hidden', 'true');
        thumb.style.gridTemplateColumns = `repeat(${shape[0].length}, 8px)`;
        shape.flat().forEach(v => {
            const dot = document.createElement('i');
            if (v) dot.className = 'on';
            thumb.appendChild(dot);
        });

        head.append(num, text, thumb);

        // Show the board right after placing, before cleared lines disappear.
        const board = document.createElement('div');
        board.className = 'mini-board';
        board.setAttribute('role', 'img');
        board.setAttribute('aria-label', `Board after placing piece ${s.piece + 1}`);
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                const isPlaced = placed.has(`${r},${c}`);
                if (isCleared(r, c)) cell.classList.add('clear');
                else if (s.board[r][c]) cell.classList.add('filled');
                if (isPlaced) cell.classList.add('placed');
                board.appendChild(cell);
            }
        }

        item.append(head, board);
        list.appendChild(item);
    });

    const footer = document.createElement('div');
    footer.className = 'continue';
    const hint = document.createElement('p');
    hint.className = 'continue-hint';
    hint.textContent = 'Made these moves? Load the final board and draw your next pieces.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-secondary';
    btn.textContent = 'Continue from here';
    btn.addEventListener('click', () => onContinue(steps.at(-1).board));
    footer.append(hint, btn);

    container.append(list, footer);
}

function showNotice(title, detail) {
    const container = document.getElementById('solution');
    container.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'notice';
    box.setAttribute('role', 'alert');
    const strong = document.createElement('strong');
    strong.textContent = title;
    box.append(strong, document.createTextNode(detail));
    container.appendChild(box);
}

function showEmptySolution() {
    document.getElementById('solution').innerHTML =
        '<p class="empty">Mark your board, draw your pieces, then tap Solve.</p>';
}

function showUnwinnable() {
    showNotice('No solution found', 'These pieces don’t fit in any order. Check that the board and pieces match your game.');
}
