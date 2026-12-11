import { useEffect, useRef, useState } from "react";
import { parseServerMessage, type ClientMessage } from "../../shared/protocol";
import { parseSignal, type SignalPayload } from "./signal";
import {
   createManifest,
   parsePayload,
   safeName,
   sendChunks,
   unchunk,
   unframe,
   type Manifest
} from "./transfer";

const fragment: string = location.hash.slice(1);
const isHost: boolean = fragment === "";

function App() {
   const [status, setStatus] = useState("Connecting...");

   const [files, setFiles] = useState<File[]>();

   const [download, setDownload] = useState<{
      url: string;
      name: string;
   } | null>(null);
   const channelRef = useRef<RTCDataChannel | null>(null);
   const offeredRef = useRef<File[]>([]);

   const [manifest, setManifest] = useState<Manifest>();

   const [progress, setProgress] = useState<number>();
   const [showProgress, setShowProgress] = useState<boolean>(false);

   useEffect(() => {
      const roomID: string = isHost ? crypto.randomUUID() : fragment;

      const ws: WebSocket = new WebSocket("/ws");
      const send = (msg: ClientMessage) => ws.send(JSON.stringify(msg));

      ws.addEventListener("open", () => {
         send(isHost ? { t: "create", room: roomID } : { t: "join", room: roomID });
      });

      const peerConnection = new RTCPeerConnection();

      if (!isHost) {
         peerConnection.addEventListener("datachannel", (e) => {
            const channel = e.channel;
            channelRef.current = channel;
            channel.addEventListener("open", () => setStatus("Channel open"));
            channel.binaryType = "arraybuffer";
            let expected: Manifest["files"] = [];
            let received: ArrayBuffer[] = [];
            let totalBytes: number = 0;
            let receivedBytes: number = 0;
            const receivedIndexes = new Map<number, Set<number>>();
            channel.addEventListener("message", (msg) => {
               if (typeof msg.data === "string") {
                  let d = parsePayload(msg.data);
                  switch (d?.t) {
                     case "manifest":
                        setManifest(d);
                        expected = d.files;
                        setStatus(`Manifest received.`);
                        totalBytes = d.files.reduce((total, file) => total + file.size, 0);
                        receivedBytes = 0;
                        receivedIndexes.clear();
                        setProgress(totalBytes === 0 ? 1 : 0);
                        break;
                     case "file-ok":
                     // todo
                     case "file-end":
                        if (!("fileID" in d) || !("chunks" in d)) break;
                        const file = expected.find((f) => f.fileID === d.fileID);
                        const blob = file && unchunk(received, file, d.chunks);
                        received = [];
                        if (!file || !blob) {
                           setStatus("Transfer failed: file incomplete");
                           break;
                        }
                        setDownload({ url: URL.createObjectURL(blob), name: safeName(file.name) });
                        setStatus(`Received ${file.name}`);
                        break;
                     default:
                        break;
                  }
               } else {
                  const chunk = unframe(msg.data);
                  if (!chunk) return;
                  const file = expected.find((item) => item.fileID === chunk.fileID);
                  if (!file) return;
                  let indexes = receivedIndexes.get(chunk.fileID);
                  if (!indexes) {
                     indexes = new Set<number>();
                     receivedIndexes.set(chunk.fileID, indexes);
                  }
                  if (indexes.has(chunk.index)) return;
                  indexes.add(chunk.index);
                  received.push(msg.data);
                  receivedBytes += chunk.payload.byteLength;
                  setProgress(totalBytes === 0 ? 1 : Math.min(receivedBytes / totalBytes, 1));
               }
            });
         });
      }

      const sendSignal = (payload: SignalPayload) => {
         send({ t: "signal", data: JSON.stringify(payload) });
      };

      peerConnection.addEventListener("icecandidate", (e) => {
         if (e.candidate) sendSignal({ kind: "ice", candidate: e.candidate.toJSON() });
      });

      ws.addEventListener("message", async (e) => {
         const msg = parseServerMessage(e.data);
         if (msg === null) return setStatus("Null received from server");

         switch (msg.t) {
            case "created": {
               setStatus(`Room created: ${location.origin}/#${roomID}`);
               break;
            }
            case "joined": {
               setStatus("Joined room. Waiting for host");
               break;
            }
            case "peer-joined": {
               setStatus("Peer connected");
               const channel = peerConnection.createDataChannel("data");
               channelRef.current = channel;
               channel.addEventListener("open", () => {
                  setStatus("Channel open");
               });
               channel.addEventListener("message", async (msg) => {
                  const d = typeof msg.data === "string" ? parsePayload(msg.data) : null;
                  switch (d?.t) {
                     case "accept":
                        const offered = offeredRef.current;
                        offeredRef.current = [];
                        setStatus("Sending files");
                        try {
                           for (const id of d.fileIDs) {
                              if (offered[id])
                                 await sendChunks(channel, offered[id], id, setProgress);
                           }
                        } catch (err) {
                           setStatus(`Send failed: ${err instanceof Error ? err.message : err}`);
                        }
                        break;
                     default:
                        break;
                  }
               });
               const offer = await peerConnection.createOffer();
               await peerConnection.setLocalDescription(offer);
               sendSignal({ kind: "offer", sdp: offer });
               break;
            }
            case "peer-left": {
               setStatus(`${isHost ? "Peer" : "Host"} left`);
               break;
            }
            case "signal": {
               const payload = parseSignal(msg.data);
               if (payload == null) return setStatus("Bad signal from peer");
               switch (payload.kind) {
                  case "offer": {
                     await peerConnection.setRemoteDescription(payload.sdp);
                     const answer = await peerConnection.createAnswer();
                     await peerConnection.setLocalDescription(answer);
                     sendSignal({ kind: "answer", sdp: answer });
                     break;
                  }
                  case "answer": {
                     await peerConnection.setRemoteDescription(payload.sdp);
                     break;
                  }
                  case "ice": {
                     peerConnection.addIceCandidate(payload.candidate);
                     break;
                  }
               }
               break;
            }
            case "error": {
               setStatus(`Error: ${msg.code}`);
               break;
            }
         }
      });

      return () => {
         ws.close();
         peerConnection.close();
      };
   }, []);

   return (
      <>
         <h1>zipwire</h1>
         <p>{status}</p>
         {isHost && (
            <input
               type="file"
               onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                     const selectedFiles = [file];
                     setFiles(selectedFiles);
                     setManifest(createManifest(selectedFiles));
                  }
               }}
            />
         )}
         {files !== undefined && isHost && (
            <div>
               <input
                  type="button"
                  value="Confirm"
                  onClick={() => {
                     setShowProgress(true);
                     if (manifest) {
                        offeredRef.current = files;
                        channelRef.current?.send(JSON.stringify(manifest));
                        setStatus("Awaiting peer confirmation");
                     } else setStatus("Manifest error");
                  }}
               />
            </div>
         )}
         {!isHost && manifest !== undefined && (
            <div>
               <input
                  type="button"
                  value="Start Download"
                  onClick={() => {
                     setShowProgress(true);
                     const fileIDs: number[] = manifest.files.map((f) => f.fileID);
                     channelRef.current?.send(JSON.stringify({ t: "accept", fileIDs: fileIDs }));
                  }}
               />
               <p>Transfer ID: {manifest.transferID}</p>
               <p>Number of files: {manifest.files.length}</p>
               <p>Files (name | type | size):</p>
               {manifest.files.map(function (f, i) {
                  return (
                     <ul key={f.fileID}>
                        {++i}. {f.name} | {f.type} | {f.size}
                     </ul>
                  );
               })}
            </div>
         )}
         {showProgress && (
            <p>
               Progress:
               <br />[{"▮".repeat(progress !== undefined ? Math.round(progress.valueOf() * 10) : 0)}
               {"▯".repeat(
                  progress !== undefined ? 10 - Math.round(progress.valueOf() * 10) : 10
               )}] {progress !== undefined ? Math.round(progress.valueOf() * 100) : 0}%
            </p>
         )}
         {download && (
            <a href={download.url} download={download.name}>
               Save {download.name}
            </a>
         )}
      </>
   );
}

export default App;
