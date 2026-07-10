"use strict";

const LINE_COUNT = 240;
const FILLER = "x".repeat(72);
const FAILURE_SENTINEL = "minato-noisy-failure: intentional bounded build failure";

for (let index = 1; index <= LINE_COUNT; index += 1) {
  const number = String(index).padStart(3, "0");
  console.log(`minato-noisy-line-${number} ${FILLER}`);
}

console.error(FAILURE_SENTINEL);
process.exitCode = 23;
