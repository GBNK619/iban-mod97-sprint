# Strategy

## Approach

The input file is read once as a raw buffer and scanned in a single
byte-level pass. No line is ever materialised as a string, so there is no
splitting, trimming, case-folding of large strings, or per-line regular
expression work. Each byte is classified directly:

- LF ends the current line and triggers its verdict.
- A space byte is skipped, which implements space stripping for free.
- A lowercase ASCII byte is folded to uppercase by subtracting 32.
- Every other byte is checked against the ASCII range expected at its
  position in the stripped line: letters in the first two positions,
  digits in the next two, and letters or digits afterwards. Any mismatch
  marks the line invalid while the scan continues to the next LF.

## Reused scratch buffer

The stripped bytes of the current line are kept in a fixed 34-byte typed
array that is reused for every line. Thirty-four is the maximum IBAN
length, so a longer line only needs its length counted and its pattern
flag tracked; bytes past the cap are never stored. This avoids allocating
an array or string per line regardless of how many lines the input has.

## Incremental mod-97

The checksum follows ISO 13616 without building the rearranged number.
Once a line passes the length and pattern checks, its stored bytes are
visited in rearranged order — from the fifth character to the end, then
the first four — and folded into a running remainder. A digit extends
the remainder by one decimal place; a letter contributes its two-digit
value (A=10 through Z=35), extending the remainder by two places. The
remainder is reduced modulo 97 at every step, so it stays tiny and plain
number arithmetic is exact. No big integers are needed. A remainder of
exactly 1 means the IBAN is valid.

## Why non-ASCII input is safe

Because classification is done on raw bytes with explicit ASCII ranges, a
byte of 128 or above can never fall inside the digit or letter ranges. A
multi-byte UTF-8 character therefore fails the pattern check byte by
byte, and it can never be mistaken for a country-code letter. The
reported country code comes only from the first two stripped bytes when
both are genuine ASCII letters; otherwise the placeholder is used.

## Output and environment

Verdicts are written byte by byte into a growable output buffer that
doubles when full, then flushed to disk in one write. The input and
output directories come from the MAKEFUN_INPUT_DIR and
MAKEFUN_OUTPUT_DIR environment variables, falling back to /input and
/output when they are unset, and the output directory is created
recursively before writing. The single .in file in the input directory
determines the output name, with the extension swapped to .out.
