import test from "node:test";
import assert from "node:assert/strict";
import {
  dateRange,
  HttpError,
  positiveInteger,
  positivePrice,
  requireId,
  validDate,
  validEmail
} from "../src/validation.js";

test("validates real calendar dates and rejects malformed dates", () => {
  assert.equal(validDate("2026-02-28", "Check-in"), "2026-02-28");
  assert.throws(() => validDate("2026-02-30", "Check-in"), HttpError);
  assert.throws(() => validDate("28-02-2026", "Check-in"), HttpError);
});

test("requires checkout to be later than check-in", () => {
  assert.doesNotThrow(() => dateRange("2026-04-10", "2026-04-11"));
  assert.throws(() => dateRange("2026-04-10", "2026-04-10"), HttpError);
  assert.throws(() => dateRange("2026-04-11", "2026-04-10"), HttpError);
});

test("validates IDs, guest counts, prices, and email addresses", () => {
  assert.equal(requireId("12"), 12);
  assert.equal(positiveInteger("2", "Numărul de persoane"), 2);
  assert.equal(positivePrice("125.50"), 125.5);
  assert.equal(validEmail("TEST@example.com"), "test@example.com");
  assert.throws(() => requireId("0"), HttpError);
  assert.throws(() => positiveInteger("21", "Numărul de persoane"), HttpError);
  assert.throws(() => positivePrice("0"), HttpError);
  assert.throws(() => validEmail("invalid"), HttpError);
});
