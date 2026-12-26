# HEIF photos

`libheif-1.23.7.js.gz` contains the unmodified JavaScript build in
`libheif-js@1.23.7/libheif/libheif.js` (Kiril Vatev and contributors).
It includes libheif and the libde265 HEVC decoder. See
[license texts](libheif-LICENSE.txt) and the upstream sources for
[libheif-js](https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212),
[libheif](https://github.com/strukturag/libheif) and
[libde265](https://github.com/strukturag/libde265).

The Android shell only updates index.html, with a 2,000,000-byte limit.
It disallows workers and WebAssembly. The build embeds this compressed JS
locally so the converter also works offline. Only the trusted build artifact
is loaded as code. Photos are always passed separately as binary data.

To reproduce or replace the decoder, unpack `npm pack libheif-js@1.23.7` in
a scratch directory. The uncompressed SHA-256 is
`7fbdcc89c4cc527cb55e8befc9c5178fc5bef6500536dd9df7fcefa1b669663c`.
The v6.9.0 bundle uses Python zopfli 0.4.0 with
`zopfli.gzip.compress(bytes, numiterations=12)` to fit the same decoder
in less space. Check the decompressed bytes against the SHA-256 above.
Run `npm run build` and `npm run verify:release` from the web root.

Since v6.18.0 the build embeds the same gzip bytes as five printable ASCII
digits per four bytes. The leading digit indicates the number of padding
bytes. scripts/build-web.mjs and src/modules/heif.js exclude the same HTML
and JavaScript delimiters. verify-heif.mjs compares every restored byte to
the vendor file before exercising photo decoding.
