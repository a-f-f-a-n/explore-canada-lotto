import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { drawGames, matchDraws, validDraw } from "../dist/draw-games.mjs";

test("each new game archive contains eligible draws in date order", async () => {
  for (const [id, game] of Object.entries(drawGames)) {
    const archive = JSON.parse(await readFile(new URL(`../dist/data/${id}.json`, import.meta.url)));
    assert.equal(archive.game, id);
    assert.ok(archive.records.length > 800);
    assert.ok(
      archive.records.every(
        (draw, index) =>
          validDraw(draw, game) && (!index || draw.date > archive.records[index - 1].date),
      ),
      id,
    );
  }
});

test("Daily Grand matches its separate Grand Number even when also drawn as a main number", () => {
  const game = drawGames["daily-grand"];
  const numbers = [2, 10, 16, 44, 49];
  const draws = [
    { date: "2026-12-03", numbers, extra: 3 },
    { date: "2026-12-07", numbers, extra: 2 },
  ];
  assert.ok(validDraw(draws[1], game));
  assert.equal(matchDraws(draws, numbers, 5, 2, true).length, 1);
  assert.equal(matchDraws(draws, numbers, 5, 2).length, 2);
  const lottario = drawGames.lottario;
  assert.equal(
    validDraw({ date: "2026-12-05", numbers: [1, 2, 3, 4, 5, 6], extra: 6 }, lottario),
    false,
  );
});
