import { expect, test } from "vitest";
import { parseSignal } from "./signal";

test.each([
   { kind: "offer", sdp: { type: "offer", sdp: "v=0" } },
   { kind: "answer", sdp: { type: "answer", sdp: "v=0" } },
   {
      kind: "ice",
      candidate: { candidate: "candidate", sdpMid: "0" }
   }
])("parseSignal accepts %j", (msg) => {
   expect(parseSignal(JSON.stringify(msg))).toEqual(msg);
});

test.each([
   "HelloWorld",
   { kind: "HelloWorld" },
   { kind: "offer" },
   { kind: "offer", sdp: null },
   { kind: "answer" },
   { kind: "answer", sdp: null },
   { kind: "ice" },
   { kind: "ice", candidate: null }
])("parseSignal rejects %j", (msg) => {
   expect(parseSignal(JSON.stringify(msg))).toBeNull();
});
