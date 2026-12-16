# zipwire

![GitHub Tag](https://img.shields.io/github/v/tag/eliapym/zipwire?include_prereleases&color=blue)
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
        <td> $\color{red}{\text{✖}}$ <b> No Signups</b></td>
        <td> $\color{green}{\text{✔}}$ <b> Transfer is fully peer-to-peer</b></td>
    </tr>
    <tr>
        <td> $\color{red}{\text{✖}}$ <b> No Transfer Limit</b></td>
        <td> $\color{green}{\text{✔}}$ <b> Safe and Secure</b></td>
    </tr>
    <tr>
        <td> $\color{red}{\text{✖}}$ <b> No Personal Data Touches the Server</b></td>
        <td> $\color{green}{\text{✔}}$ <b> Completely Free to Use</b></td>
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

### Run It Locally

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
