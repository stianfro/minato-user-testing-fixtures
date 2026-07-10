"use strict";

const LINE_COUNT = 240;
const FILLER = "x".repeat(72);

for (let index = 1; index <= LINE_COUNT; index += 1) {
  const number = String(index).padStart(3, "0");
  console.log(`minato-noisy-line-${number} ${FILLER}`);
}
