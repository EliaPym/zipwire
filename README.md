# zipwire

![GitHub Tag](https://img.shields.io/github/v/tag/eliapym/zipwire?include_prereleases&color=orange)
[![CI](https://github.com/EliaPym/zipwire/actions/workflows/ci.yml/badge.svg)](https://github.com/EliaPym/zipwire/actions/workflows/ci.yml)
![Static Badge](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat&logo=typescript&logoColor=white)
![Static Badge](https://img.shields.io/badge/React-19-61DAFB?style=flat&logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white)
![GitHub License](https://img.shields.io/github/license/eliapym/zipwire?link=https%3A%2F%2Fgithub.com%2FEliaPym%2Fzipwire%2Fblob%2Fdev%2Flicense)

Zipwire is an open-source peer-to-peer file transer service.

No data is routed through the server, and WebRTC encrypts every data packet.

<!-- markdownlint-disable MD033 -->
<table>
    <tr>
        <td> $\color{#ff0000}{\text{✖}}$ <b> No Signups</b></td>
        <td> $\color{#00ff00}{\text{✔}}$ <b> Transfer is fully peer-to-peer</b></td>
    </tr>
    <tr>
        <td> $\color{#ff0000}{\text{✖}}$ <b> No Transfer Limit</b></td>
        <td> $\color{#00ff00}{\text{✔}}$ <b> Safe and Secure</b></td>
    </tr>
    <tr>
        <td> $\color{#ff0000}{\text{✖}}$ <b> No Personal Data Touches the Server</b></td>
        <td> $\color{#00ff00}{\text{✔}}$ <b> Completely Free to Use</b></td>
    </tr>
</table>

## Table of Contents

- [Features](#features)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Run It Locally](#run-it-locally)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Features

- **Share the Link:** the host generates a link, shares it with the recipient
- **Direct Transfer:** files are sent directly between the two peers over a WebRTC data channel
- **Receiver Must Approve:** receiver can see the details of all files ready to be transferred, and has to accept before any data flows
- **Secure:** links are one-time use, receiver has to accept the transfer to start, all packets are encrypted by WebRTC with DTLS, and most importantly, the server doesn't touch any of the transferred data
- **Integrity Checks:** each file is verified after the transfer before it can be saved
- **Nothing Stored:** rooms live in the servers memory and disappear as soon as either peer leaves

## How It Works

The signalling server (node.js) only helps to establish the WebSocket connection between the two peers. Once connected, data can transfer directly without need for the server.

```mermaid
sequenceDiagram
    participant S as Sender
    participant WS as Signalling server
    participant R as Receiver
 
    S->>WS: Create room
    WS-->>S: Room ready (sender shares the link)
    R->>WS: Join room (ID from the link)
    WS-->>S: Receiver joined
    S->>WS: WebRTC offer + ICE candidates
    WS->>R: Forwarded unchanged
    R->>WS: WebRTC answer + ICE candidates
    WS->>S: Forwarded unchanged
 
    rect rgba(46, 160, 67, 0.15)
        Note over S,R: Direct WebRTC data channel (DTLS-encrypted)
        S->>R: File list (names, types, sizes)
        R->>S: Accept
        S->>R: File data in 64 KiB chunks
        R->>S: Confirms each file
    end
```

## Tech Stack

| Layer | Technology |
| ----- | ---------- |
| Frontend | React 19 + TypeScript, built with Vite |
| Peer-to-Peer | WebRTC, WebSockets, STUN Server |
| Signalling Server | Node.js, WebSocketServer |
| Testing | Vitest |
| Linting | oxlint, Prettier |
| CI | GitHub Actions |

## Project Structure

```bash
zipwire/
├── .github/workflows/ci.yml
├── .prettierrc
├── .oxlint.json
├── shared/                             # Used by both /web and /server
│   └── protocol.ts                     # Defined protocol messages and parser
├── server/
│   ├── package.json
│   └── src/
│       ├── server.ts                   # WebSocket Signalling Server
│       └── protocol.test.ts
├── web/
│   ├── vite.config.ts
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── App.tsx                     # UI and client side WebRTC logic
│       ├── signal.ts                   # Parser for WebRTC handshake
│       ├── transfer.ts                 # File list, chunking, backpressure and reassembly
│       └── *.test.ts
├── package.json
└── license
```

## Getting Started

### Prerequisites

- Node.js `24+`
- npm (included with Node.js)
- A browser such as Chrome, Edge, Firefox, or Safari

### Run It Locally

1. Clone the repo and install dependancies

    ```bash
    git clone https://github.com/EliaPym/zipwire.git
    cd zipwire
    npm install
    ```

2. Start the signalling server

    ```bash
    node server/src/server.ts
    # Signalling server running: ws://127.0.0.1:8080
    ```

3. In a second terminal, run the web app

    ```bash
    npm run dev -w web -- --host
    # ➜  Local:   https://localhost:5173/
    # ➜  Network: https://192.168.0.1:5173/
    ```

4. Open the webpage

    - Open <https://localhost:5173>. This tab is the host.
    - Open the link in a new tab. This tab is the receiver.
    - Once both tabs read *Channel Open* you can begin the transfer
    - On the host tab, select a file and confirm
    - On the receiver tab, accept the transfer
    - Click *Start Download* and then save the files

> [!NOTE]
> The dev server uses a self-signed HTTPS certificate, so your browser will show a warning the first time. That's expected locally. HTTPS also lets you test from another device on the same network, such as your phone: open the **Network** URL that Vite prints.

## Roadmap

## Contributing

Contributions, issues, and feature requests are welcome.

1. Fork the project
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for details.

---

**Elia Pym |** [elia.pym@e-p.dev](mailto:elia.pym@e-p.dev) **|** [LinkedIn](https://linkedin.com/in/EliaPym) **|** [GitHub](https://github.com/EliaPym)
