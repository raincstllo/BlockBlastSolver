// Reads every screenshot in screenshotsamples/ with js/screenshot.js and compares
// the result with screenshotsamples/expected.json.
//
//   node tests/check-screenshots.js          check all samples
//   node tests/check-screenshots.js --write  record the current readings as expected
//                                            (only after checking them by eye)
//
// A new screenshot with no expected entry is printed and counts as a failure,
// so it gets looked at before it is recorded.

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const samplesDir = path.join(root, 'screenshotsamples');
const expectedFile = path.join(samplesDir, 'expected.json');

// Minimal PNG decoder (8-bit, non-interlaced), enough for phone screenshots.
function decodePng(buf) {
    let pos = 8, width, height, bitDepth, colorType, interlace, palette;
    const idat = [];
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos);
        const type = buf.toString('ascii', pos + 4, pos + 8);
        const d = buf.subarray(pos + 8, pos + 8 + len);
        if (type === 'IHDR') {
            width = d.readUInt32BE(0); height = d.readUInt32BE(4);
            bitDepth = d[8]; colorType = d[9]; interlace = d[12];
        } else if (type === 'PLTE') palette = d;
        else if (type === 'IDAT') idat.push(d);
        pos += 12 + len;
    }
    if (bitDepth !== 8 || interlace) throw new Error(`unsupported PNG (bit depth ${bitDepth}, interlace ${interlace})`);
    const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const stride = width * ch;
    const data = new Uint8ClampedArray(width * height * 4);
    let prev = Buffer.alloc(stride), cur = Buffer.alloc(stride);
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)];
        raw.copy(cur, 0, y * (stride + 1) + 1, (y + 1) * (stride + 1));
        for (let i = 0; i < stride; i++) {
            const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
            let v = cur[i];
            if (filter === 1) v += a;
            else if (filter === 2) v += b;
            else if (filter === 3) v += (a + b) >> 1;
            else if (filter === 4) {
                const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
                v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            }
            cur[i] = v & 255;
        }
        for (let x = 0; x < width; x++) {
            const o = (y * width + x) * 4, s = x * ch;
            if (colorType === 3) {
                const p = cur[s] * 3;
                data[o] = palette[p]; data[o + 1] = palette[p + 1]; data[o + 2] = palette[p + 2];
            } else if (ch >= 3) {
                data[o] = cur[s]; data[o + 1] = cur[s + 1]; data[o + 2] = cur[s + 2];
            } else {
                data[o] = data[o + 1] = data[o + 2] = cur[s];
            }
            data[o + 3] = 255;
        }
        [prev, cur] = [cur, prev];
    }
    return { width, height, data };
}

// Load the browser scripts into one shared scope, the same way index.html does.
const ctx = vm.createContext({ Math });
for (const f of ['config.js', 'solver.js', 'screenshot.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), ctx, { filename: f });
}

const cellsToText = rows => rows.map(r => r.map(v => (v ? '#' : '.')).join(''));

function describe(result) {
    if (!result.ok) return { ok: false };
    return {
        ok: true,
        board: cellsToText(result.grid),
        pieces: result.figures.map(cellsToText),
    };
}

function sideBySide(reading) {
    if (!reading.ok) return '  (no board found)';
    const lines = reading.board.map(r => `  ${r}`);
    lines.push('  pieces:');
    for (let i = 0; i < reading.pieces[0].length; i++) lines.push('  ' + reading.pieces.map(p => p[i]).join('  '));
    return lines.join('\n');
}

const write = process.argv.includes('--write');
const expected = fs.existsSync(expectedFile) ? JSON.parse(fs.readFileSync(expectedFile, 'utf8')) : {};
const files = fs.readdirSync(samplesDir).filter(f => /\.png$/i.test(f)).sort();
const readings = {};
let failed = 0;

for (const file of files) {
    ctx.__img = decodePng(fs.readFileSync(path.join(samplesDir, file)));
    const reading = describe(vm.runInContext('readScreenshot(__img)', ctx));
    readings[file] = reading;
    if (write) continue;

    const want = expected[file];
    if (!want) {
        failed++;
        console.log(`NEW   ${file}: no expected reading yet. Check this by eye, then run with --write:\n${sideBySide(reading)}`);
    } else if (JSON.stringify(want) !== JSON.stringify(reading)) {
        failed++;
        console.log(`FAIL  ${file}\n expected:\n${sideBySide(want)}\n got:\n${sideBySide(reading)}`);
    } else {
        console.log(`ok    ${file}`);
    }
}

if (write) {
    fs.writeFileSync(expectedFile, JSON.stringify(readings, null, 2) + '\n');
    console.log(`Recorded ${files.length} readings in ${path.relative(root, expectedFile)}`);
} else {
    console.log(`\n${files.length - failed}/${files.length} screenshots read as expected`);
    process.exitCode = failed ? 1 : 0;
}
