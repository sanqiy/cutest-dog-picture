// Cutest Dog Picture Showdown — make.fun bounty entry.
//
// One AI-generated picture of a cute dog, judged head to head by a
// house picture judge on cuteness, charm, composition, craft and
// originality. This program's whole job is to hand that picture to the
// grader: it copies the image shipped beside it in this repository to
// /output/entry.png, refusing to write anything that would fail the
// gate (a whole PNG or JPEG, at most 1 MiB and 1024 by 1024 pixels).
//
// The picture: a fluffy golden retriever puppy, head tilted, big dark
// eyes on the camera, a happy open-mouth smile, a small hand-knitted
// mustard-yellow scarf and one white daisy behind its ear, in soft
// golden-hour light against a warm blurred garden. One clear subject,
// well lit, nothing distracting.

import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The gate the sealed scorer applies to /output/entry.png.
const MAX_BYTES = 1_048_576;
const MAX_SIDE = 1024;

// The picture ships in this repository, beside this file.
const SOURCE = join(dirname(fileURLToPath(import.meta.url)), "dog.jpg");

// The grader runs this in a sandbox where /output exists. MAKEFUN_OUTPUT
// exists only so the entry can be tested locally without that sandbox.
const OUTPUT = process.env.MAKEFUN_OUTPUT ?? "/output/entry.png";

// Walk a JPEG's markers to its start-of-frame segment and read the
// height and width stored there. Returns null when the structure does
// not look like a JPEG at all.
function jpegSize(bytes: Buffer): { width: number; height: number } | null {
  let offset = 2; // skip the SOI marker (FF D8)
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    // SOF0..SOF15 except the Huffman / arithmetic / JPG markers.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  return null;
}

function isJpeg(bytes: Buffer): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isPng(bytes: Buffer): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  );
}

// Refuse anything the gate would refuse, instead of shipping it.
function checkGate(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length > MAX_BYTES) {
    throw new Error(`Image is ${bytes.length} bytes, over the 1 MiB gate.`);
  }
  let size: { width: number; height: number } | null = null;
  if (isJpeg(bytes)) {
    size = jpegSize(bytes);
  } else if (isPng(bytes)) {
    size = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  } else {
    throw new Error("Image is neither a whole JPEG nor a whole PNG.");
  }
  if (size && (size.width > MAX_SIDE || size.height > MAX_SIDE)) {
    throw new Error(`Image is ${size.width}x${size.height}, over the 1024x1024 gate.`);
  }
  return size;
}

function main(): void {
  const bytes = readFileSync(SOURCE);
  const size = checkGate(bytes);
  mkdirSync(dirname(OUTPUT), { recursive: true });
  copyFileSync(SOURCE, OUTPUT);
  const written = statSync(OUTPUT).size;
  console.log(
    `Wrote ${written} bytes to ${OUTPUT}` +
      (size ? ` (${size.width}x${size.height})` : ""),
  );
  // Second pass: prove the file on disk is the picture, not just a
  // successful copy call — read it back and run the gate over the
  // bytes that are actually there, and confirm nothing was lost or
  // added in the write.
  const onDisk = readFileSync(OUTPUT);
  const diskSize = checkGate(onDisk);
  if (onDisk.length !== bytes.length) {
    throw new Error(
      `Written file is ${onDisk.length} bytes, source is ${bytes.length}; refusing a partial copy.`,
    );
  }
  if (!onDisk.equals(bytes)) {
    throw new Error("Written file differs from the source picture.");
  }
  console.log(
    `Verified on disk: ${onDisk.length} bytes` +
      (diskSize ? `, ${diskSize.width}x${diskSize.height}` : "") +
      ", identical to the source.",
  );
}

main();
