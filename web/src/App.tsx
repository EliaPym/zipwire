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
   chunkCount,
   type Manifest
} from "./transfer";

const fragment: string = location.hash.slice(1);
const isHost: boolean = fragment === "";

function App() {
   const [status, setStatus] = useState("Connecting...");
   const [roomLink, setRoomLink] = useState<string>();
   const [copiedButtonText, setCopiedButtonText] = useState<string>("Copy to clipboard");

   const [files, setFiles] = useState<File[]>();

   const [download, setDownload] = useState<
      {
         url: string;
         name: string;
      }[]
   >([]);
   const channelRef = useRef<RTCDataChannel | null>(null);
   const offeredRef = useRef<File[]>([]);
   const pendingRef = useRef(0);
   const acceptedRef = useRef(false);

   const [manifest, setManifest] = useState<Manifest>();

   const progressStep: number = 10;
   const [progress, setProgress] = useState<number>();

   useEffect(() => {
      const roomID: string = isHost ? crypto.randomUUID() : fragment;

      const ws: WebSocket = new WebSocket("/ws");
      const send = (msg: ClientMessage) => ws.send(JSON.stringify(msg));

      ws.addEventListener("open", () => {
         send(isHost ? { t: "create", room: roomID } : { t: "join", room: roomID });
      });

      const peerConnection = new RTCPeerConnection({
         iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
      });

      peerConnection.addEventListener("connectionstatechange", () => {
         if (peerConnection.connectionState === "failed") setStatus("Connection failed");
      });

      if (!isHost) {
         peerConnection.addEventListener("datachannel", (e) => {
            const channel = e.channel;
            channelRef.current = channel;
            channel.addEventListener("open", () => setStatus("Channel open"));
            channel.binaryType = "arraybuffer";
            let expected: Manifest["files"] = [];
            let received: ArrayBuffer[] = [];
            channel.addEventListener("message", (msg) => {
               if (typeof msg.data === "string") {
                  let d = parsePayload(msg.data);
                  switch (d?.t) {
                     case "manifest":
                        acceptedRef.current = false;
                        setManifest(d);
                        expected = d.files;
                        setStatus(`Manifest received.`);
                        break;
                     case "file-end":
                        if (!("fileID" in d) || !("chunks" in d)) break;
                        const file = expected.find((f) => f.fileID === d.fileID);
                        const blob = file && unchunk(received, file, d.chunks);
                        received = [];
                        if (!file || !blob) {
                           setStatus("Transfer failed: file incomplete");
                           break;
                        }
                        const url = URL.createObjectURL(blob);
                        setDownload((prev) => [...prev, { url, name: safeName(file.name) }]);
                        setStatus(`Received ${file.name}`);
                        channel.send(JSON.stringify({ t: "file-ok", fileID: file.fileID }));
                        break;
                     default:
                        break;
                  }
               } else {
                  const file = expected.find((f) => f.fileID === unframe(msg.data)?.fileID);
                  if (!acceptedRef.current || !file || received.length >= chunkCount(file.size))
                     return;
                  received.push(msg.data);
                  setProgress(received.length / chunkCount(file.size));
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
               const link = `${location.origin}/#${roomID}`;
               setRoomLink(link);
               setStatus(`Room created: ${link}`);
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
                        pendingRef.current = d.fileIDs.filter((id) => offered[id]).length;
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
                     case "file-ok":
                        setStatus(
                           --pendingRef.current > 0
                              ? `${pendingRef.current} file(s) left to confirm`
                              : "All files delivered"
                        );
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
         <p>
            {status}{" "}
            {(roomLink !== undefined || roomLink !== "") && isHost && (
               <input
                  type="button"
                  value={copiedButtonText}
                  onClick={() => {
                     navigator.clipboard.writeText(roomLink ? roomLink : "");
                     setCopiedButtonText("Copied!");
                  }}
               />
            )}
         </p>
         {isHost && (
            <input
               type="file"
               onChange={(e) => {
                  const file = e.target.files;
                  if (file) {
                     const selectedFiles = file;
                     setFiles(Object.values(file));
                     setManifest(createManifest(Object.values(selectedFiles)));
                  }
               }}
               multiple
            />
         )}
         {files !== undefined && isHost && (
            <div>
               <input
                  type="button"
                  value="Confirm"
                  onClick={() => {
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
                     acceptedRef.current = true;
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
         {progress !== undefined && (
            <p>
               Progress:
               <br />[{"▮".repeat(Math.round(progress * progressStep))}
               {"▯".repeat(progressStep - Math.round(progress * progressStep))}]{" "}
               {Math.round(progress * 100)}%
            </p>
         )}
         {!isHost && download.length > 1 && (
            <input
               type="button"
               value="Save all"
               onClick={() => {
                  download.forEach((d, i) =>
                     setTimeout(
                        () =>
                           Object.assign(document.createElement("a"), {
                              href: d.url,
                              download: d.name
                           }).click(),
                        i * 200
                     )
                  );
               }}
            />
         )}
         {download.map((d) => (
            <p key={d.url}>
               <a href={d.url} download={d.name}>
                  Save {d.name}
               </a>
            </p>
         ))}
      </>
   );
}

export default App;
