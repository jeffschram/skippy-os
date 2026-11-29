// Draws the app icons from the Skippy OS mark (docs/brand/skippy-logo.svg).
// Run from apps/web with: node scripts/make-icons.mjs
// It writes src/app/icon.svg, src/app/apple-icon.png, src/app/favicon.ico and the manifest's PNGs in public/.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";

// sharp comes with Next.js, so it is borrowed from there rather than added as a dependency.
const sharp = createRequire(createRequire(import.meta.url).resolve("next"))("sharp");

const TILE = "#171717";
const INK = "#ffffff";

// The mark's lines, in the logo's own units. Its outline spans 198 wide and 228 tall, centred on (102, 117).
const MARK = [
  "M102 3 201 60 151.5 88.5 201 117 201 174 102 231 3 174 52.5 145.5 3 117 3 60Z",
  "M3 60 201 174M52.5 88.5 102 60 151.5 88.5M52.5 145.5 102 174 151.5 145.5",
];

/** The mark on a square tile, `size` across, `height` tall, with lines `weight` wide (all in the tile's pixels). */
function tile({ size, height, weight, radius }) {
  const scale = height / 228;
  const lines = MARK.map((d) => `<path d="${d}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${radius}" fill="${TILE}"/>
  <g transform="translate(${size / 2} ${size / 2}) scale(${+scale.toFixed(5)}) translate(-102 -117)" fill="none" stroke="${INK}" stroke-width="${+(weight / scale).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round">${lines}</g>
</svg>
`;
}

async function png(svg, file) {
  await sharp(Buffer.from(svg)).png().toFile(file);
}

// The tab icon: drawn small, so its lines are heavier.
writeFileSync("src/app/icon.svg", tile({ size: 32, height: 21, weight: 1.9, radius: 7 }));

// Home Screen and install icons. iOS and maskable icons are full squares; the system rounds them.
await png(tile({ size: 180, height: 108, weight: 6, radius: 0 }), "src/app/apple-icon.png");
await png(tile({ size: 192, height: 116, weight: 6.5, radius: 42 }), "public/icon-192.png");
await png(tile({ size: 512, height: 308, weight: 16, radius: 112 }), "public/icon-512.png");
// A maskable icon must keep its picture inside the middle 80% circle.
await png(tile({ size: 512, height: 250, weight: 14, radius: 0 }), "public/icon-maskable-512.png");

// favicon.ico for browsers that ask for it: a 32 and a 16 pixel PNG in one file.
const sizes = [32, 16];
const images = await Promise.all(
  sizes.map((size) =>
    sharp(Buffer.from(tile({ size, height: size * 0.66, weight: size / 16, radius: size * 0.22 })))
      .png()
      .toBuffer(),
  ),
);
const head = Buffer.alloc(6 + 16 * images.length);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(images.length, 4);
let offset = head.length;
images.forEach((image, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(sizes[i], at);
  head.writeUInt8(sizes[i], at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(image.length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += image.length;
});
writeFileSync("src/app/favicon.ico", Buffer.concat([head, ...images]));
console.log("Icons written.");
