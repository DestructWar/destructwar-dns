<div align="center">
  <img src="app/favicon.svg" width="72" height="72" alt="">
  <h1>DestructWar DNS</h1>
  <p>Benchmark public DNS resolvers, inspect the Windows DNS cache and change resolvers with a one-click restore.</p>
  <p><a href="https://github.com/DestructWar/destructwar-dns/releases/latest"><strong>Download for Windows</strong></a> &nbsp;|&nbsp; <a href="#use">How to use it</a> &nbsp;|&nbsp; <a href="CHANGELOG.md">Changelog</a></p>
</div>

![Resolvers ranked by response time](docs/screenshots/compare.png)

## What it does

| | |
|---|---|
| **Compare resolvers** | Your current server against Cloudflare, Google, Quad9, AdGuard and others, or any address you enter |
| **Fair test** | Every server gets the same questions in turn. First answers and repeated answers are shown separately |
| **Cache** | Search what Windows remembers, and clear it when needed |
| **Change DNS** | Pick a resolver for an adapter. The exact command is shown before anything runs |
| **Restore** | The settings from before the first change are saved and can be brought back with one click |

## Install

Requires Windows 10 or 11, 64 bit.

**Installer.** Download the setup file from [Releases](https://github.com/DestructWar/destructwar-dns/releases/latest). It installs for your account only and needs no administrator rights. The file is not code signed, so Windows SmartScreen warns about an unknown publisher. Compare its SHA-256 with `SHA256SUMS.txt` from the same release before you continue:

```powershell
Get-FileHash .\destructwar-dns-setup-1.0.0.exe
```

**From source.** With [Node.js](https://nodejs.org) 22 or newer. The tool itself has no dependencies, so `npm install` is not needed:

```sh
git clone https://github.com/DestructWar/destructwar-dns.git
cd destructwar-dns
npm start
```

The interface opens in your browser. `npm run sample` starts it with generated data, which is what the screenshots show.

## Use

1. Select servers and press **Start test**. Run it on the network you actually use.
2. Press **Use** beside a result, or open **Settings**.
3. Check the command and confirm. Windows asks for administrator permission.
4. **Restore** brings back the earlier settings at any time.

![The exact command before it runs](docs/screenshots/change.png)

![The DNS cache of Windows](docs/screenshots/cache.png)

## Good to know

- Times are full round trips of DNS questions over UDP, sent by the tool itself.
- The original settings are stored in `%LOCALAPPDATA%\DestructWar\DNS`. If you delete that folder, restore is no longer possible.

## Limits

- Plain DNS over UDP only. DNS over HTTPS settings of Windows are not changed.
- A VPN or a managed company network can override the DNS settings.
- The fastest resolver by a few milliseconds makes no noticeable difference.

## Privacy

Everything stays on your PC. There is no telemetry, update check or account. DNS questions go only to the servers you select, for the names in the list. The interface talks to a small server that listens on this computer only and requires a random key for each session. Details are in [SECURITY.md](SECURITY.md).

## Development

```sh
npm install        # type checker and Electron, for development only
npm test           # unit, service and browser tests, need Chrome or Edge
npm run typecheck
npm run desktop    # the desktop window
npm run package    # the installer, written to release/
```

| Folder | Content |
|---|---|
| `app` | Interface, plain ES modules without a build step |
| `server` | Local server. `native.cs` holds every call into Windows |
| `desktop` | Electron window around the same server |
| `test` | Automated tests |

## License

[MIT](LICENSE). The bundled Onest and JetBrains Mono fonts are under the [SIL Open Font License](app/ds/fonts).
