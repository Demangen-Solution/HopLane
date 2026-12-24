import test from "node:test";
import assert from "node:assert/strict";
import { chooseSpeech, travelQuestions, waitingAlert } from "../src/voice/speech.ts";
const voice = (language: string, name = language) => ({ identifier: name, name, language });
const question = travelQuestions.destination;
test("Urdu is spoken by an Urdu voice, or by a Hindi one in its own script", () => {
  const all = [voice("en-US"), voice("hi-IN"), voice("ur-IN"), voice("ur-PK", "Basic"), voice("ur-PK", "Uzma Online (Natural)")];
  assert.deepEqual(chooseSpeech(question, all), { text: question.ur, language: "ur-PK", voice: "Uzma Online (Natural)" });
  assert.deepEqual(chooseSpeech(question, [voice("en-US"), voice("hi_IN", "Google हिन्दी")]), { text: question.hi, language: "hi-IN", voice: "Google हिन्दी" });
});
test("a device with neither voice stays silent instead of misreading", () => {
  assert.equal(chooseSpeech(question, [voice("en-US"), voice("hu-HU")]), null);
  assert.equal(chooseSpeech(question, [])?.language, "ur-PK");
});
test("spoken sentences never mix in Roman Urdu", () => {
  for (const spoken of [...Object.values(travelQuestions), waitingAlert("", 0), waitingAlert("", 1), waitingAlert("", 7)]) {
    assert.doesNotMatch(spoken.ur + spoken.hi, /[a-z]/i);
    assert.match(spoken.ur, /[\u0600-\u06ff]/);
    assert.match(spoken.hi, /[\u0900-\u097f]/);
  }
  assert.match(waitingAlert("Tower", 1).ur, /ایک مسافر انتظار کر رہا ہے/);
});
