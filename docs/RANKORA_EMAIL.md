# Email (SMTP)

Rankora's Docker stack (`deploy/rankora/compose.yaml`) can email a weekly report and rank-drop alerts through your own SMTP account. It is off until you set the variables below. Hosted installs keep using Loops and are not affected.

## Set up

Add these to the `.env` next to your Compose file, then redeploy:

| Variable                     | Notes                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `MAIL_GATEWAY_SECRET`        | Required to turn email on. A random string of at least 32 characters, e.g. `openssl rand -hex 32`.             |
| `SMTP_HOST`                  | Your SMTP server.                                                                                              |
| `SMTP_PORT`                  | Default `587`.                                                                                                 |
| `SMTP_USER`, `SMTP_PASSWORD` | Leave empty for a server that needs no login.                                                                  |
| `SMTP_FROM`                  | Sender, e.g. `Rankora <reports@example.com>`.                                                                  |
| `SMTP_SECURE`                | `true` for implicit TLS. Default: on for port 465, off otherwise (STARTTLS is used when the server offers it). |

`BETTER_AUTH_URL` must be your public Rankora URL: the emails link to it.

How it works: the app cannot open SMTP connections itself, so it posts each message to a small `mail-gateway` service in the same Compose network, which sends it with nodemailer. That service publishes no port and rejects any request without `MAIL_GATEWAY_SECRET`.

## What is sent

- **Weekly report.** Every Monday after 15:00 UTC, one email per project that has Search Console connected: clicks, impressions, CTR and position against the week before, the biggest query and page movers, rank-tracking ups and downs, and the latest site audit. Projects with no Search Console impressions that week get nothing.
- **Rank-drop alert.** After a scheduled rank check completes, one email per check listing the keywords (per device) that lost 3 or more positions, or fell out of the tracked range, since the check before it. At most 25 rows are listed. The first check of a tracker has nothing to compare against and sends nothing. Trackers set to manual checks never alert.

## Who receives it

Everyone with access to the project: owners and admins, plus members the project was shared with. There is no per-person opt-out yet. Accounts being deleted and guest accounts are skipped.

Each email is sent once per project and week (or per rank check). If the SMTP account is down, the next 5-minute run tries again after a short wait.
