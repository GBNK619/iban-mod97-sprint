import * as fs from "node:fs";
import * as path from "node:path";

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

let inName = "";
for (const name of fs.readdirSync(inDir)) {
  if (name.endsWith(".in")) {
    inName = name;
    break;
  }
}

const data = fs.readFileSync(path.join(inDir, inName));

// Reused scratch space for the stripped bytes of a single line.
// A valid IBAN is at most 34 characters, so nothing larger is stored.
const codes = new Uint8Array(34);

// Growable output buffer, written byte by byte.
let out = Buffer.allocUnsafe(data.length > 65536 ? data.length : 65536);
let outPos = 0;

let n = 0; // stripped length of the current line
let bad = false; // current line broke the IBAN character pattern

function flushLine() {
  const hasCc =
    n >= 2 &&
    codes[0] >= 65 &&
    codes[0] <= 90 &&
    codes[1] >= 65 &&
    codes[1] <= 90;

  let valid = false;
  if (hasCc && !bad && n >= 15 && n <= 34) {
    // ISO 13616 mod-97 over the rearranged order: index 4..end, then 0..3.
    let rem = 0;
    for (let i = 4; i < n; i++) {
      const c = codes[i];
      rem = c <= 57 ? (rem * 10 + c - 48) % 97 : (rem * 100 + c - 55) % 97;
    }
    for (let i = 0; i < 4; i++) {
      const c = codes[i];
      rem = c <= 57 ? (rem * 10 + c - 48) % 97 : (rem * 100 + c - 55) % 97;
    }
    const MOD97_TARGET = 1; // ISO 13616 check value
    valid = rem === MOD97_TARGET;
  }

  if (outPos + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2);
    out.copy(bigger, 0, 0, outPos);
    out = bigger;
  }

  out[outPos++] = hasCc ? codes[0] : 88; // country letter or 'X'
  out[outPos++] = hasCc ? codes[1] : 88;
  out[outPos++] = 32; // space
  if (valid) {
    out[outPos++] = 86; // V
    out[outPos++] = 65; // A
    out[outPos++] = 76; // L
    out[outPos++] = 73; // I
    out[outPos++] = 68; // D
  } else {
    out[outPos++] = 73; // I
    out[outPos++] = 78; // N
    out[outPos++] = 86; // V
    out[outPos++] = 65; // A
    out[outPos++] = 76; // L
    out[outPos++] = 73; // I
    out[outPos++] = 68; // D
  }
  out[outPos++] = 10; // LF

  n = 0;
  bad = false;
}

// Single pass over the raw bytes. Working at byte level means any
// non-ASCII byte (>= 128) simply fails the ASCII range checks below,
// so it can never be mistaken for a letter or digit.
for (let i = 0; i < data.length; i++) {
  let b = data[i];

  if (b === 10) {
    flushLine();
    continue;
  }
  if (b === 32) continue; // spaces are stripped
  if (b >= 97 && b <= 122) b -= 32; // a-z -> A-Z

  const pos = n++;
  if (pos < 34) codes[pos] = b;

  if (pos < 2) {
    if (b < 65 || b > 90) bad = true;
  } else if (pos < 4) {
    if (b < 48 || b > 57) bad = true;
  } else if (!((b >= 48 && b <= 57) || (b >= 65 && b <= 90))) {
    bad = true;
  }
}

// Spec guarantees a trailing LF; this only guards a truncated final line.
if (data.length > 0 && data[data.length - 1] !== 10) flushLine();

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, inName.slice(0, -3) + ".out"),
  out.subarray(0, outPos),
);
