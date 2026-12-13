# MIL-00R-ENGINE-B — Integrated recovery review

The local benchmark pairs `strategic-land-v2` and `mil00r-v1` with economy contract 1.0.0. Each receipt comes from settling a real economic week. Ordinary fictional and European matches retain their pinned rules and saves. The benchmark has no persistent save slot. Owner review, physical measurements and the recruitment interface remain pending.

## One weekly transaction

1. Open a validated new match. Freeze each country's annual military budget, GDP deflator, pay split, equipment reference prices, mix, establishment and original national zone list. The runtime validates these inputs against the opening fixture on restore.
2. Plan from the last settled ledger. Read prices and funded share through `getMilitaryResources`. Divide the current deflator by the opening deflator. Read sovereign bond-market access from `getCountryEconomy`. The current combat integration supplies the AI's war signal from participation in an opening engagement. A future formal-war system can supply that signal separately.
3. Pass mobilisation, replacement procurement and supplementary personnel cost effects to `advanceWeekTogether`. Its game callback resolves land orders, then refits eligible survivors using the trained depot and equipment already on hand. Opening-backlog pacing, reservations, priority tiers, the training delay and the two distinct Hold policies use the existing recovery adapter.
4. The economy applies territorial changes, fiscal commands and effects, clears markets, audits conservation and publishes its summary. The settled week is the summary cursor minus one. Validate the receipts and apply funding corrections once. Newly delivered goods first become available the following week. A personnel-cost-only week can settle without a procurement receipt.
5. Check the game, economic session, recovery ledgers, population basis, controllers and receipt identities together. The caller receives the new pair only after these checks pass. An exception leaves the two opening states available for retry. The bridge obtains equipment exclusively from replacement delivery lines.

The 61-zone economic world uses the original legal owner exactly once per zone. The six playable countries have 46 simulated national provinces. Opening zone populations are expressed in millions and are converted to whole personnel equivalents once per zone. France has nine simulated zones, including Corsica. The displayed overseas departments are excluded by draft.3 itself. A country with no domestic market defers purchases and retains its obligations.

The land-only supply rule is observable in the draft.3 test. Two French formations start at 20,000 PE. After one week the mainland formation has 22,500 PE and the Corsican formation still has 20,000 PE. The current proxy can treat adjacent friendly provinces on a multi-province island as supplied. Actual maritime supply, ports and local reserves remain MIL-02 work.

## D1 and D6

For supplementary personnel cost, the adapter checks the exact echoed plan, the authoritative funded share, non-negative finite amounts, the cash pay component and the identity `paid = pay + goods`. The cash component follows the economy's configured military pay split. Summing payments across markets permits a relative cash tolerance of 1e-12. Zero funding permits zero payment. The goods component uses actual clearing prices and can legitimately bring total payment above the funded plan.

All ten unpatched compatibility scenarios settled all 540 weeks (1,620 country-weeks). The largest relative treasury stock-flow error was 2.2e-14. No country-week credited equipment outside the receipt or failed the debt check. In the full-strength partial-funding case, personnel spending reached 1.0218 times the funded plan. Fifty normal-supply weeks exercised personnel cost alone. These ten adapter diagnostics are separate from the complete game-bridge runs below.

One ledger tick now represents 1e-9 of a physical good. Monetary accounting in the adapter uses 1e-6 currency units. Budget weights remain 57% land equipment and 43% support, with arms, munitions and vehicles weighted 6:12:15. Inputs and stored totals are checked non-negative safe integers. Products and ratios use BigInt before conversion back to checked integers. Each persisted column can hold up to 9,007,199,254,740,991 ticks, approximately 9.007 million physical goods. An outgoing order must also round-trip through the engine's floating-point quantity at its original tick. Exceeding either limit stops the turn. Fractional delivered ticks round down, so a receipt can lose less than one nanounit per good per settlement. Complete sets use the scarcest required good.

| Opening category value error | Small arms | Munitions | Military vehicles |
|---|---:|---:|---:|
| France | 0.00125% | 0.00031% | 0.00005% |
| Germany | 0.00001% | 0.00093% | 0.00027% |
| United Kingdom | 0.00024% | 0.00060% | 0.00031% |
| Italy | 0.00242% | 0.00098% | 0.00143% |
| Poland | 0.00331% | 0.00080% | 0.00197% |
| Türkiye | 0.00001% | 0.00162% | 0.00110% |

## Paired saves and failure tests

The explicit review runtime uses save envelope version 3. It includes the economic session, strategic combat state, frozen recovery inputs, scaled physical inventory and obligations, cohorts, cumulative recruitment and issuance, refit priorities, AI Hold counters, settled week and last request ID per country. The economic state fingerprint pairs the exact financial history with the game. A canonical record separately pairs the last consumed receipts with the economic report, which is outside the engine state fingerprint. The usual payload SHA-256 covers both. Checkpoint encoding and restoration each compute the authoritative economic fingerprint once and reuse it for both the European identity and recovery pairing. A fresh runtime reconstructed from the same opening can restore the pair. The old ordinary envelope versions remain available to their original readers. Experimental recovery snapshots missing the new unit scale are rejected.

The paired reader also checks every national report against the same week's raw GDP and indicators in economic history, current market access, finances, control, population and policy. It reconciles budget totals with the recorded balance and sector output with controlled regions. These checks run at opening, before and after settlement, at encoding and on restore. They do not change the V3 representation. The old ordinary readers do not call this validator.

Tests inject missing, duplicate, malformed, wrongly funded and out-of-order receipts **after** real economic settlement. Every rejected transaction preserves the opening checkpoint bytes. Other tests refuse mismatched financial histories at the same clock, a modified receipt report, an old quantity scale and a partial pair. Checkpoints round-trip during combat, training, shortage, reservation rejection, funding correction and AI Hold. A depleted mainland division can receive real refits after combat. A separate finite-pool stress case exhausts the pool and switches policies without recreating personnel. The paired replay starts **after week 52 settles**, restores into the week-53 cursor and repeats weeks 53–156.

## Approved treasury diagnostic

The existing controlled comparison uses draft.3, a moderate military-industry shortage, paced replacement requests and the matching run without replacement orders. Both arms use the real market. The order schedule is fixed by the diagnostic. This isolates the treasury effect from changes in combat or recruitment. Values are percentage points of annual GDP except the consecutive-week count. The central-bank column measures additional lending attributable to replacement orders.

| Country | Peak extra cash | Mean from W13 | Weeks above 0.25, longest run | W156 extra cash | Largest weekly debt rise | Central bank |
|---|---:|---:|---:|---:|---:|---:|
| Limit | 1.000 | 0.300 | 10 | 0.250 | 1.000 | 0 |
| France | 0.694 | 0.173 | 5 | 0.068 | 0.419 | 0 |
| Germany | 0.648 | 0.178 | 7 | 0.044 | 0.347 | 0 |
| United Kingdom | 0.845 | 0.233 | 6 | 0.074 | 0.544 | 0 |
| Italy | 0.456 | 0.101 | 3 | 0.040 | 0.345 | 0 |
| Poland | 0.723 | 0.149 | 6 | 0.047 | 0.469 | 0 |
| Türkiye | 0.502 | 0.133 | 5 | 0.069 | 0.338 | 0 |

## Complete bridge runs

Each row represents 156 settlements using the production bridge. Normal supply uses Increased recruitment and no attack orders. The shortage driver sends eligible player divisions to occupied adjacent targets, removes 95% of the three equipment goods from controlled zones in weeks 6–48 and 75–125, and sets national recruitment to Hold in weeks 81–88. The engine's markets continue trading throughout. Outstanding demand can therefore still be fulfilled. The United Kingdom and Türkiye have no eligible foreign land target in this fixture.

The small-country case adds two half-strength illustrative Czech formations in memory. France retains the human seat and the Czech AI plans its own recovery. The Czech formations cannot refit in their single isolated zone. Its 92-division run is reported separately from the six-country 90-division baseline. Counts of fronts, partial lines and receipts cover the whole match.

| Run | Weeks with fronts | Longest uninterrupted run | Peak fronts | Partial delivery lines | Week 52 active PE / treasury | Week 104 active PE / treasury | Week 156 active PE / treasury |
|---|---:|---:|---:|---:|---:|---:|---:|
| France · normal | 0 | 0 | 0 | 0 | 375,000 / 142.01 | 375,000 / 147.53 | 375,000 / 153.73 |
| France | 144 | 71 | 3 | 95 | 303,291 / 142.84 | 282,184 / 148.28 | 287,302 / 154.48 |
| Germany | 120 | 11 | 3 | 40 | 234,924 / 169.75 | 202,655 / 175.31 | 203,766 / 182.23 |
| United Kingdom | 0 | 0 | 0 | 0 | 350,000 / 115.76 | 350,000 / 118.83 | 350,000 / 122.52 |
| Italy | 117 | 3 | 2 | 27 | 331,368 / 113.80 | 309,218 / 117.05 | 314,108 / 120.50 |
| Poland | 155 | 152 | 2 | 2 | 284,564 / 48.41 | 269,025 / 50.56 | 276,057 / 52.98 |
| Türkiye | 0 | 0 | 0 | 7 | 500,000 / 63.57 | 500,000 / 65.40 | 500,000 / 67.55 |
| Czech fixture | 144 | 71 | 3 | 245 | 25,000 / 14.56 | 25,000 / 14.28 | 25,000 / 14.13 |

The France combat case issued 82,498 / 164,998 / 262,498 cumulative personnel replacements by weeks 52 / 104 / 156. The week-52 checkpoint reproduced the entire final game/economy save byte for byte. Every run also restored and re-encoded its final checkpoint. No reservation rejections arose in these eight particular runs. The separate integrated fictional fixture exercised actual reservation-price refusals, partial and zero funding, labour correction, AI Hold, and restoration across these conditions. The production economy runs its money, bonds and goods conservation audit each week. [All 24 observations, including training, sets, physical obligations, debt and weekly real GDP](MIL-00R-data/engine-b-integration.csv)

## Performance and regression evidence

All times are milliseconds. Node v24.22.1 ran the eight cases sequentially on a Linux development host. Startup includes verifying draft.3 and opening the pair. Save/restore includes encoding, checksumming, decoding, validating and restoring one complete pair. The comparison and tail replay happen outside timed turns.

| Run | Startup | Median | P95 | Slowest | Save/restore |
|---|---:|---:|---:|---:|---:|
| Acceptance limit | 1,000 | 250 | 500 | 1,000 | 1,000 |
| France · normal | 122.7 | 92.6 | 157.8 | 427.9 | 260.7 |
| France | 92.3 | 126.3 | 1466.9 | 3039.6 | 234.0 |
| Germany | 151.0 | 104.9 | 473.3 | 2408.8 | 258.0 |
| United Kingdom | 80.9 | 101.9 | 557.7 | 1852.9 | 244.8 |
| Italy | 72.8 | 104.6 | 272.2 | 1834.9 | 216.7 |
| Poland | 65.3 | 145.1 | 545.3 | 1301.3 | 1543.0 |
| Türkiye | 103.5 | 102.4 | 261.1 | 638.7 | 220.9 |
| Czech fixture | 69.1 | 102.2 | 142.0 | 184.4 | 250.9 |

The first exploratory run overlapped other validation work. Its French normal-supply slowest turn reached 1,324 ms. The synthetic small-country median and maximum reached 251 and 1,134 ms. The table reports the second full sequential run, before removing duplicate checkpoint fingerprint work. That optimization changes save/restore work only. Five of eight cases exceeded at least one timing limit. France, Germany, the UK, Italy and Poland exceeded the slowest-turn limit. France, the UK and Poland also exceeded P95, and Poland exceeded the save/restore limit. The earlier sequential eight-case run passed all five limits in every case. The military and economic observations were identical across the two runs. Host performance, asset transfer time and Safari memory pressure still need physical testing.

Fresh-process repeats of the five affected cases met all five limits for France, Germany, the United Kingdom and Poland. Their slowest weeks measured 405, 395, 326 and 384 ms respectively. Individual-process profiling reproduced a slow Italian turn. Of 1,522 ms in week 40, 1,356 ms elapsed inside the economic transaction outside its land callback, 148 ms in the economic state fingerprint, 3.5 ms in land settlement and refits, and 15 ms elsewhere. The same fixture produced the same personnel and economic outcomes. The cause of the timing variation within the economic transaction remains open. This branch preserves the economic rules and the five timing limits.

In Chromium with an iPhone-sized touch viewport, the authenticated HTTPS artifact ran both French profiles. Portrait normal measured 193.5 / 59.4 / 146.0 / 377.1 / 208.8 ms. Landscape combat with shortages measured 113.3 / 52.6 / 92.2 / 186.5 / 219.2 ms. Both restored their checkpoints. The isolated browser context had zero IndexedDB databases after reload. A separate client trusted the test CA and checked all ten artifact files for unauthorized rejection and authenticated byte equality.

Linux WebKitGTK also completed the French combat/shortage case in portrait, restored the paired checkpoint, resized to landscape and reloaded to a fresh chooser. Startup / median / P95 / slowest / save-restore were 375.0 / 44.5 / 187.0 / 509.0 / 201.0 ms.

- Game, UI and geography suite passed 269/269. Economy passed 241/241, with another 3/3 long tests including the 10,000-week conservation runs and the treasury comparison.
- App and economy TypeScript checks passed. The ordinary, WORLD-04 local and MIL-00R local builds passed. The distribution audit counted 0 / 8 / 8 approved package assets respectively. The immutable scenario files and economic engine sources have no diff against the baseline.
- Chromium SAVE-01 passed in portrait and landscape. GAME-UX-01 passed at four viewport sizes and with the restored defeat report. Its previously documented intermittent Week 2 timeout did not occur in this run.

## Reproduce the checks

Use the repository root, Node 24 and the checked-in lockfiles. The last three commands build the ordinary game, the existing draft.3 review configuration and the isolated integration benchmark for the audit.

Run the Node comparison separately from the private review builds. The benchmark writes one JSON result per case on stdout and prints each exceeded timing limit on stderr. It finishes the requested cases and exits with status 1 if any missed a limit. Keep all measurements, including slow runs.

```sh
npm ci
npm --prefix economy-engine ci
npm test
npm --prefix economy-engine test
npm --prefix economy-engine run test:long
npm --prefix economy-engine run typecheck
node --experimental-strip-types docs/military/tools/mil00r_adapter_compat.ts
node --experimental-strip-types scripts/economy/bench_recovery_node.ts
npm run build
npm run build -- --mode world04-local
npm run build -- --mode mil00r-local
python3 scripts/economy/audit_world04_artifact.py --recovery
```

## Private iPhone review

1. Check out the reviewed commit. Build and audit the three directories using the commands above. On Windows, `py -3` can replace `python3`. Install Caddy 2.8 or later on the computer. Put the computer and iPhone on the same private Wi-Fi. Find the computer's private Wi-Fi IPv4 address in its network settings. Leave router forwarding off.
2. Run `caddy hash-password`, type a new review password and keep the resulting hash. From the repository root, set the address and hash. Replace the example address with the computer's Wi-Fi address and paste the complete hash in single quotes.

   macOS Terminal:

   ```sh
   export REVIEW_IP='192.168.1.23'
   export REVIEW_PASSWORD_HASH='PASTE_HASH_HERE'
   caddy run --adapter caddyfile --config scripts/economy/Caddyfile.recovery
   ```

   Windows PowerShell:

   ```powershell
   $env:REVIEW_IP = '192.168.1.23'
   $env:REVIEW_PASSWORD_HASH = 'PASTE_HASH_HERE'
   caddy run --adapter caddyfile --config scripts/economy/Caddyfile.recovery
   ```

3. In a second terminal, find the certificate directory with `caddy environ | grep "^caddy.AppDataDir="` on macOS, or `caddy environ | Select-String "^caddy.AppDataDir="` in PowerShell. Inside that directory transfer **only** `pki/authorities/local/root.crt` privately to the iPhone. Install the profile under Settings → General → VPN & Device Management, then enable the certificate under General → About → Certificate Trust Settings. On Windows, allow the Caddy process on the **private** firewall profile for port 8443. If Safari reports a certificate error, check the trusted root and address before continuing.
4. Open `https://192.168.1.23:8443/heartland/` in Safari using the actual address. Sign in as `owner` with the password you typed. Check the displayed commit. If the page does not load, check the shared network, address, firewall and that Caddy is still running from the repository root. A guest Wi-Fi network may isolate clients.
5. Select **France → Normal supply**, leave Safari in front, and record the five measurements. Repeat with **Combat and shortages**. Record the engagement weeks and partial deliveries, the restored-checkpoint confirmation, and the recruitment/refit/treasury rows at weeks 52, 104 and 156. Rotate the phone to check landscape. The startup limit is 1,000 ms, median 250 ms, P95 500 ms, slowest turn 1,000 ms, and save/restore 1,000 ms. Record cold and later runs separately.
6. Reload. The benchmark returns to its initial chooser. All match data and checkpoints live in tab memory. After testing, stop Caddy with Ctrl+C and remove the temporary certificate profile from the phone.

The server binds the chosen local address, challenges every asset and sends `Cache-Control: no-store`. The review directory contains its HTML, one JS bundle and the eight checksum-verified draft.3 package files, including NOTICE.md and ATTRIBUTION.json. The two licence files are linked on the benchmark page. The ordinary distribution contains zero European package assets.
