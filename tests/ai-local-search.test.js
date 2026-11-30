import test from "node:test";
import assert from "node:assert/strict";
import { filterAuthorizedMessages, rankLocalMessages } from "../src/lib/aiLocalSearch.js";

test("local chat search rejects messages outside the current user's authorized chat set", () => {
  const messages = [
    { chatId: "member-group", text: "payment bug" },
    { chatId: "left-group", text: "payment bug" },
  ];
  const allowed = filterAuthorizedMessages(messages, ["member-group"]);
  assert.deepEqual(allowed.map((message) => message.chatId), ["member-group"]);
});

test("local lexical search supports Devanagari and Latin message text without a network call", () => {
  const messages = [
    { id: "en", text: "The payment bug is fixed", createdAt: new Date().toISOString() },
    { id: "hi", text: "पेमेंट वाला बग ठीक है", createdAt: new Date().toISOString() },
  ];
  assert.equal(rankLocalMessages(messages, "payment bug")[0]?.id, "en");
  assert.equal(rankLocalMessages(messages, "पेमेंट बग")[0]?.id, "hi");
});

test("local ranking expands related wording for cross-chat natural language queries", () => {
  const results = rankLocalMessages([{ id: "invoice", text: "The invoice checkout issue was fixed", createdAt: new Date().toISOString() }], "payment bug");
  assert.equal(results[0]?.id, "invoice");
});
