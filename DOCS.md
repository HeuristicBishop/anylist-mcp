# AnyList MCP for Home Assistant

This app runs the anylist-mcp server inside Home Assistant. It gives Claude
(and Home Assistant's own assistants) your AnyList shopping lists, recipes,
recipe collections and meal plan. AnyList has no public API: this uses an
unofficial client, so an AnyList change can break it.

## Install

This repository is private, so Home Assistant needs a read-only token to
download it.

1. On GitHub, create a fine-grained personal access token with access to only
   this repository and **Contents: Read-only**.
2. In Home Assistant: **Settings → Apps** (called Add-ons before 2026) **→ App
   store → ⋮ → Repositories**, and add
   `https://x-access-token:<TOKEN>@github.com/HeuristicBishop/anylist-mcp`.
3. Install **AnyList MCP**. Home Assistant builds it on the device, which
   takes a few minutes the first time.

Updates: bump `version` in `config.yaml` and push; Home Assistant then offers
the update.

## Configuration

| Option | Required | What it does |
| --- | --- | --- |
| `anylist_email` | yes | Your AnyList sign-in email. |
| `anylist_password` | yes | Your AnyList password. Kept in this app's private data, never in the repository. `!secret anylist_password` reads it from `secrets.yaml`. |
| `default_list` | no | List used when a request names none, such as `Groceries`. |
| `home_assistant_discovery` | no (on) | Offers the server to Home Assistant's **Model Context Protocol** integration with a generated token. |
| `web_login_password` | no | Only for the direct tunnel route below. Empty turns the server's own sign-in page off. |
| `allowed_redirect_hosts` | no | Extra OAuth redirect hosts, direct route only. Claude's are built in. |
| `base_url` | no | Public HTTPS URL, direct route only. |
| `session_idle_minutes` | no (30) | How long the AnyList connection stays open after the last request. |

The app generates its own encryption key, session secret and discovery token
on first start and keeps them in its `/data` folder, which Home Assistant
backups include. Port 3000 is off by default: Home Assistant reaches the app on
its internal network.

## Route A: Claude through Home Assistant Link (Nabu Casa)

Home Assistant Link only forwards Home Assistant itself, not app ports. So
Claude talks to Home Assistant's MCP server, which passes the AnyList tools
through from this app:

```
Claude ──HTTPS + Home Assistant sign-in──▶ https://<id>.ui.nabu.casa/api/mcp
        └─ Model Context Protocol Server (exposes only the "AnyList MCP" tools)
           └─ Model Context Protocol integration ──internal network + token──▶ this app
```

1. Update Home Assistant to **2026.12.2 or newer** (the December 2026
   security release; Home Assistant Link is turned off on older versions). If
   remote access was switched off, turn it back on from your Nabu Casa account
   page after updating.
2. Fill in the options above and start the app. The log should say
   `Signed in to AnyList` and `Offered http://…/mcp to Home Assistant`.
3. **Settings → Devices & services**: a discovered **AnyList MCP** entry
   appears. Select **Add**. No URL or password is needed.
4. **Settings → Devices & services → Model Context Protocol Server**
   (add it if missing) **→ Configure**:
   - Turn off **Expose all AI tools** and select only **AnyList MCP**.
   - Turn off **Require an administrator account**.
5. Create a Home Assistant user just for Claude (**Settings → People → Add
   person**, allow sign-in, not an administrator).
6. In Claude: **Settings → Connectors → Add custom connector**, URL
   `https://<your-id>.ui.nabu.casa/api/mcp`. Sign in as the Claude user.

## Route B: Claude straight to this app through a tunnel

Use this if Route A loses something you need (for example Claude's follow-up
questions when a request is ambiguous, which Home Assistant does not pass
through). It needs a tunnel app such as Tailscale (Funnel) or Cloudflared,
pointed at `http://<this app's hostname>:3000`.

1. Set `base_url` to the tunnel's HTTPS URL and set `web_login_password`.
2. In Claude, add a custom connector with that URL and sign in with your
   AnyList email and `web_login_password`.

## Troubleshooting

- `Could not connect to AnyList`: check the email and password; sign in at
  anylist.com to confirm them.
- No discovered entry: check that `home_assistant_discovery` is on, then
  restart the app. Or add the **Model Context Protocol** integration by hand
  with URL `http://<this app's hostname>:3000/mcp`.
