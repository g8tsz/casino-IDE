"""Repack books_*.jsonl.zst as a single zstd frame (same JSONL content, byte for byte).
Slot Engine writes many frames, some empty; Node's zstd stream (used by the local LGS) stops at an empty frame.
    python tools/repack_books.py <folder>"""
import hashlib, sys
from pathlib import Path
import zstandard as zstd
d = Path(sys.argv[1])
for f in sorted(d.glob('books_*.jsonl.zst')):
    src = f.read_bytes()
    out, data = [], src
    while data:
        dobj = zstd.ZstdDecompressor().decompressobj()
        out.append(dobj.decompress(data))
        data = dobj.unused_data
    plain = b''.join(out)
    packed = zstd.ZstdCompressor(level=12, threads=-1).compress(plain)
    assert zstd.ZstdDecompressor().decompress(packed, max_output_size=len(plain) + 1) == plain
    tmp = f.with_suffix('.tmp'); tmp.write_bytes(packed); tmp.replace(f)
    n = plain.count(bytes([10]))
    print(f'{f.name}: {len(src):,} -> {len(packed):,} bytes, {n:,} books, sha256(content) {hashlib.sha256(plain).hexdigest()[:16]}')
