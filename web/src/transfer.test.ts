import { expect, test } from "vitest";

import {
   CHUNK_SIZE,
   createManifest,
   frame,
   parsePayload,
   sendChunks,
   unchunk,
   unframe
} from "./transfer";

function testChannel(bufferedAmount = 0) {
   const sent: (string | Uint8Array<ArrayBuffer>)[] = [];
   const channel = Object.assign(new EventTarget(), {
      bufferedAmount,
      bufferedAmountLowThreshold: 0,
      send: (data: string | Uint8Array<ArrayBuffer>) => sent.push(data)
   });
   return { channel, sent, rtc: channel as unknown as RTCDataChannel };
}

test("frame writes [fileID u32][index u32][payload] big-endian, unframe reads it back", () => {
   expect([...frame(1, 2, new Uint8Array([9]).buffer)]).toEqual([0, 0, 0, 1, 0, 0, 0, 2, 9]);
   expect(unframe(frame(0xffffffff, 0xfffffffe, new ArrayBuffer(0)).buffer)).toMatchObject({
      fileID: 0xffffffff,
      index: 0xfffffffe
   });
   expect(unframe(new ArrayBuffer(7))).toBeNull();
});

test.each([
   [0, 0],
   [1, 1],
   [CHUNK_SIZE, 1],
   [CHUNK_SIZE + 1, 2],
   [3 * CHUNK_SIZE + 7, 4] // four chunks, last is partial
])("a %i-byte file goes out as %i chunks and comes back intact", async (size, chunks) => {
   const bytes = new Uint8Array(size).map((_, i) => i % 251);
   const { rtc, sent } = testChannel();
   await sendChunks(rtc, new File([bytes], "a.bin"), 0, () => {});

   expect(parsePayload(sent.pop() as string)).toEqual({ t: "file-end", fileID: 0, chunks });
   const messages = sent.map((m) => (m as Uint8Array<ArrayBuffer>).buffer);
   const blob = unchunk(messages, { fileID: 0, name: "a.bin", size, type: "" }, chunks);
   expect(new Uint8Array(await blob!.arrayBuffer())).toEqual(bytes);
});

test("unchunk rejects chunks out of order, missing, from another file or the wrong total", () => {
   const file = { fileID: 0, name: "a.bin", size: 2, type: "" };
   const msgs = [0, 1].map((i) => frame(0, i, new Uint8Array([i]).buffer).buffer);
   expect(unchunk(msgs, file, 2)).not.toBeNull();
   expect(unchunk([msgs[1], msgs[0]], file, 2)).toBeNull();
   expect(unchunk([msgs[0]], file, 2)).toBeNull();
   expect(unchunk(msgs, { ...file, fileID: 1 }, 2)).toBeNull();
   expect(unchunk(msgs, { ...file, size: 3 }, 2)).toBeNull();
});

test("sendChunks waits for bufferedamountlow while more than 8 MiB is queued", async () => {
   const { channel, rtc, sent } = testChannel(9 * 1024 * 1024);
   const done = sendChunks(rtc, new File(["x"], "a.bin"), 0, () => {});
   await new Promise((r) => setTimeout(r, 10));
   expect(sent).toHaveLength(0);
   expect(channel.bufferedAmountLowThreshold).toBe(1024 * 1024);

   channel.bufferedAmount = 0;
   channel.dispatchEvent(new Event("bufferedamountlow"));
   await done;
   expect(sent).toHaveLength(2); // the chunk, then file-end
});

test("parsePayload accepts the manifest createManifest builds", () => {
   const manifest = createManifest([
      new File(["ab"], "a.txt", { type: "text/plain" }),
      new File([], "b")
   ]);
   expect(manifest.files.map((f) => f.fileID)).toEqual([0, 1]);
   expect(parsePayload(JSON.stringify(manifest))).toEqual(manifest);
});

test.each([
   { t: "accept", fileIDs: [0, 1] },
   { t: "file-end", fileID: 0, chunks: 2 },
   { t: "file-ok", fileID: 0xffffffff }
])("parsePayload accepts %j", (msg) => {
   expect(parsePayload(JSON.stringify(msg))).toEqual(msg);
});

const file = { fileID: 0, name: "a", size: 1, type: "" };
const manifest = (files: unknown[]) =>
   JSON.stringify({ t: "manifest", transferID: 0, files, chunkSize: CHUNK_SIZE });

test("manifest builder creates valid manifest", () => {
   expect(parsePayload(manifest([file]))).not.toBeNull();
});

test.each([
   "nope",
   "null",
   "[]",
   '{"t":"hello"}',
   manifest([file, file]), // duplicate IDs
   manifest([{ ...file, size: -1 }]),
   manifest([42]),
   '{"t":"accept","fileIDs":["0"]}',
   '{"t":"file-end","fileID":0}',
   '{"t":"file-ok","fileID":4294967296}'
])("parsePayload rejects %s", (text) => {
   expect(parsePayload(text)).toBeNull();
});
