# Security

## Reporting a vulnerability

Please use **Security > Report a vulnerability** on this repository to open a private report. Do not open a public issue for security problems. Include the version, the steps to reproduce and the impact you see.

Only the latest release receives fixes.

## Design

- The server listens on `127.0.0.1` only. Each start creates a random 256 bit key, and every request needs it.
- Host and Origin headers are checked, which stops other websites and DNS rebinding.
- The interface can only request operations from a fixed list. Every value is validated, and no text is ever run as a command.
- Windows functions are called by a small helper that is compiled in memory from the C# source in this repository.
- The desktop window runs sandboxed without Node.js access and can only reach its own server.
- The tool runs without administrator rights. Only the one command you confirm is elevated.
- That command is built from a number and parsed IP addresses. No text from the interface reaches it.
- The saved settings are checked before they are used, because they end up in an elevated command.
