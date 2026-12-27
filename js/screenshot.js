// Reads the board and pieces from a game screenshot. Pure logic on raw RGBA
// pixels (like canvas ImageData): no DOM access, no fixed colors or skins.
// Every decision compares parts of the screenshot with each other.

function makeImageReader(img) {
    const { width, height, data } = img;
    const rgb = (x, y) => {
        const i = (Math.round(y) * width + Math.round(x)) * 4;
        return [data[i], data[i + 1], data[i + 2]];
    };
    return { width, height, rgb };
}

function colorDistance(a, b) {
    const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dr * dr + dg * dg + db * db);
}

function luminance(c) {
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
}

function median(values) {
    const s = [...values].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
}

function medianColor(colors) {
    return [0, 1, 2].map(k => median(colors.map(c => c[k])));
}

// ---------- Board ----------

// The board is the tallest stretch of rows whose left and right edges (where the
// row stops looking like the page background) stay put and form a square.
function findBoard(im) {
    const { width, height, rgb } = im;
    const step = Math.max(1, Math.round(height / 1200));
    const rows = [];

    for (let y = Math.floor(height * 0.1); y < height * 0.9; y += step) {
        const refL = rgb(1, y), refR = rgb(width - 2, y);
        let left = -1, right = -1;
        for (let x = 2; x < width / 2; x++) {
            if (colorDistance(rgb(x, y), refL) > 40 && colorDistance(rgb(x + 2, y), refL) > 40) { left = x; break; }
        }
        for (let x = width - 3; x > width / 2; x--) {
            if (colorDistance(rgb(x, y), refR) > 40 && colorDistance(rgb(x - 2, y), refR) > 40) { right = x; break; }
        }
        rows.push({ y, left, right });
    }

    // Decorations beside the board (glowing dots, lights) push the edges out on a
    // few rows at a time, so a run may skip short stretches of rows that don't match.
    const maxGap = height * 0.02;
    const matches = (row, start) => Math.abs(row.left - start.left) <= width * 0.01
        && Math.abs(row.right - start.right) <= width * 0.01;

    let best = null;
    let i = 0;
    while (i < rows.length) {
        const start = rows[i];
        if (start.left < 0 || start.right < 0 || start.right - start.left < width * 0.5) { i++; continue; }
        const run = [start];
        let j = i + 1;
        while (j < rows.length && rows[j].y - run.at(-1).y <= maxGap) {
            if (matches(rows[j], start)) run.push(rows[j]);
            j++;
        }
        j = rows.indexOf(run.at(-1)) + 1;

        const left = median(run.map(r => r.left));
        const right = median(run.map(r => r.right));
        const size = right - left;
        const tall = run.at(-1).y - run[0].y;
        const squareness = Math.min(size, tall) / Math.max(size, tall);
        if (squareness > 0.85 && (!best || tall > best.tall)) {
            // Rounded corners trim the run a little at both ends, so centre a square on it.
            const mid = (run[0].y + run.at(-1).y) / 2;
            best = { left, top: mid - size / 2, size, tall };
        }
        i = j;
    }
    return best && { left: best.left, top: best.top, size: best.size };
}

// Average color and texture of the middle of one cell.
function sampleCell(im, cx, cy, half) {
    const colors = [];
    const step = Math.max(1, Math.round(half / 6));
    for (let dy = -half; dy <= half; dy += step) {
        for (let dx = -half; dx <= half; dx += step) colors.push(im.rgb(cx + dx, cy + dy));
    }
    const mean = [0, 1, 2].map(k => colors.reduce((s, c) => s + c[k], 0) / colors.length);
    const lums = colors.map(luminance);
    const lumMean = lums.reduce((s, v) => s + v, 0) / lums.length;
    const texture = Math.sqrt(lums.reduce((s, v) => s + (v - lumMean) ** 2, 0) / lums.length);
    return { mean, texture };
}

// Splits cells into two groups by color (2-means). Returns null if they all look alike.
function splitTwoGroups(cells) {
    let a = 0, b = 0, far = -1;
    for (let i = 0; i < cells.length; i++) {
        for (let j = i + 1; j < cells.length; j++) {
            const d = colorDistance(cells[i].mean, cells[j].mean);
            if (d > far) { far = d; a = i; b = j; }
        }
    }
    if (far < 35) return null;

    let centers = [cells[a].mean, cells[b].mean];
    let labels = [];
    for (let iter = 0; iter < 10; iter++) {
        labels = cells.map(c => (colorDistance(c.mean, centers[0]) <= colorDistance(c.mean, centers[1]) ? 0 : 1));
        centers = [0, 1].map(g => {
            const members = cells.filter((_, i) => labels[i] === g);
            return members.length ? [0, 1, 2].map(k => members.reduce((s, c) => s + c.mean[k], 0) / members.length) : centers[g];
        });
    }
    return { labels, centers, gap: colorDistance(centers[0], centers[1]) };
}

function readBoard(im, rect) {
    const pad = rect.size * 0.012; // board frame
    const pitch = (rect.size - 2 * pad) / COLS;
    const half = Math.max(2, Math.floor(pitch * 0.25));
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            cells.push(sampleCell(im, rect.left + pad + (c + 0.5) * pitch, rect.top + pad + (r + 0.5) * pitch, half));
        }
    }

    const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    const split = splitTwoGroups(cells);
    if (!split) return { grid, pitch, unsure: false }; // every cell looks the same: an empty board

    // Empty cells are all the same flat color; blocks are shaded, textured or multicolored.
    const stats = [0, 1].map(g => {
        const members = cells.filter((_, i) => split.labels[i] === g);
        const texture = members.reduce((s, c) => s + c.texture, 0) / (members.length || 1);
        const spread = members.reduce((s, c) => s + colorDistance(c.mean, split.centers[g]), 0) / (members.length || 1);
        return texture + spread;
    });
    const emptyGroup = stats[0] <= stats[1] ? 0 : 1;
    split.labels.forEach((g, i) => { grid[Math.floor(i / COLS)][i % COLS] = g === emptyGroup ? 0 : 1; });
    return { grid, pitch, unsure: split.gap < 45 };
}

// ---------- Pieces ----------

// Marks tray pixels that differ from the page background, on a coarse grid.
function trayMask(im, area, step) {
    const edge = [];
    for (let x = area.left; x <= area.right; x += step) edge.push(im.rgb(x, area.top), im.rgb(x, area.bottom));
    for (let y = area.top; y <= area.bottom; y += step) edge.push(im.rgb(area.left, y), im.rgb(area.right, y));
    const bg = medianColor(edge);
    const bgLum = Math.max(1, luminance(bg));

    // A drop shadow is the background made darker: same hue, lower brightness.
    // Dark pieces (deep red, blue) are darker too, but their hue gives them away.
    const isShadow = p => {
        const k = luminance(p) / bgLum;
        if (k >= 1) return false;
        return colorDistance(p, bg.map(v => v * k)) < 35;
    };

    const cols = Math.floor((area.right - area.left) / step) + 1;
    const rows = Math.floor((area.bottom - area.top) / step) + 1;
    const mask = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
        const p = im.rgb(area.left + c * step, area.top + r * step);
        return colorDistance(p, bg) > 45 && !isShadow(p);
    }));
    return { mask, rows, cols };
}

// Bounding box of the foreground in mask columns [c0, c1), ignoring stray specks.
function maskBounds(mask, c0, c1) {
    const minCount = 3;
    const rowHits = mask.map(row => row.slice(c0, c1).filter(Boolean).length);
    const colHits = [];
    for (let c = c0; c < c1; c++) colHits.push(mask.reduce((s, row) => s + (row[c] ? 1 : 0), 0));
    const r0 = rowHits.findIndex(n => n >= minCount);
    if (r0 < 0) return null;
    const r1 = rowHits.length - 1 - [...rowHits].reverse().findIndex(n => n >= minCount);
    const k0 = colHits.findIndex(n => n >= minCount);
    const k1 = colHits.length - 1 - [...colHits].reverse().findIndex(n => n >= minCount);
    if (k0 < 0) return null;
    return { r0, r1, c0: c0 + k0, c1: c0 + k1 };
}

function readPieces(im, rect, pitch) {
    const step = Math.max(1, Math.round(pitch / 32));
    const area = {
        left: Math.round(rect.left),
        right: Math.round(rect.left + rect.size),
        top: Math.round(rect.top + rect.size * 1.06),
        bottom: Math.min(im.height - 1, Math.round(rect.top + rect.size * 1.5)),
    };
    if (area.bottom <= area.top) return Array.from({ length: FIGURE_COUNT }, () => null);
    const { mask, cols } = trayMask(im, area, step);

    // The game shows tray blocks at a fixed fraction of a board cell.
    const unit = (pitch * 0.45) / step;
    const slotWidth = cols / FIGURE_COUNT;

    return Array.from({ length: FIGURE_COUNT }, (_, slot) => {
        const box = maskBounds(mask, Math.floor(slot * slotWidth), Math.floor((slot + 1) * slotWidth));
        if (!box) return null;
        const w = box.c1 - box.c0 + 1, h = box.r1 - box.r0 + 1;
        const nw = Math.min(FIGURE_SIZE, Math.max(1, Math.round(w / unit)));
        const nh = Math.min(FIGURE_SIZE, Math.max(1, Math.round(h / unit)));
        if (w < unit * 0.5 || h < unit * 0.5) return null;

        const fig = createEmptyFigure();
        const bw = w / nw, bh = h / nh;
        for (let i = 0; i < nh; i++) {
            for (let j = 0; j < nw; j++) {
                // Fraction of the block's middle that is foreground.
                let on = 0, total = 0;
                for (let y = box.r0 + (i + 0.25) * bh; y < box.r0 + (i + 0.75) * bh; y++) {
                    for (let x = box.c0 + (j + 0.25) * bw; x < box.c0 + (j + 0.75) * bw; x++) {
                        total++;
                        if (mask[Math.round(y)][Math.round(x)]) on++;
                    }
                }
                if (total && on / total > 0.5) fig[i][j] = 1;
            }
        }
        return fig;
    });
}

// Returns { ok, grid, figures, unsure } or { ok: false } if no board was found.
function readScreenshot(img) {
    const im = makeImageReader(img);
    const rect = findBoard(im);
    if (!rect) return { ok: false };
    const board = readBoard(im, rect);
    const figures = readPieces(im, rect, board.pitch).map(f => f || createEmptyFigure());
    return { ok: true, grid: board.grid, figures, unsure: board.unsure };
}
