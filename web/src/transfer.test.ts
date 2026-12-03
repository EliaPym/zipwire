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
