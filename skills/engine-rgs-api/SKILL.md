---
name: engine-rgs-api
description: Engine's RGS API reference: launch URL and query params, API flow and every wallet endpoint with request and response bodies (authenticate, balance, play, end-round, bet/event), jurisdiction switches, error codes, a minimal example client, money in micro-units, the full supported currency table with symbols, decimals and placement, supported languages, bet levels and minimum bet sizes, bet modes and cost multipliers. Load before writing or reviewing any frontend code that talks to the RGS or displays money.
---

# RGS API (Engine)

Source: Engine's RGS documentation, as supplied by the studio on 2026-11-23. Treat it as the reference for how a game
front end talks to the Remote Game Server. Endpoint details (request and response bodies, error codes) are on Engine's
"Wallet endpoints" page.

The Remote Game Server (RGS) is the API the game's front end talks to. It authenticates the player's session, places
bets, settles rounds and returns the player's balance.

Engine's TypeScript client wraps the endpoints and reads the launch parameters: https://github.com/engineio/ts-client

## API flow

- Every flow starts with `/wallet/authenticate`, called when the game first loads. It authenticates the `sessionID` for
  `/wallet/play`, `/wallet/balance`, `/wallet/end-round` and `/bet/event`. Until it has been called, those endpoints
  return `400 ERR_VAL`.
- Basic flow: `/wallet/play` places a bet and opens a round → play the round's animations → `/wallet/end-round` settles it.
- A round that pays nothing is closed by `/wallet/play` itself: the returned `round.active` is `false` and there is
  nothing to end. A round with a win stays active until `/wallet/end-round`, which pays it out. **Check `round.active`
  rather than assuming.**
- A player can have only one active round. `/wallet/play` while a round is active returns `400 ERR_VAL`.
- Long rounds (a bonus): record how far the player has watched with `/bet/event`. After a reload,
  `/wallet/authenticate` returns the unfinished round and `round.event` holds the last value recorded, so the game knows
  where to resume.

## Launch URL

```
https://{team}.live.engine.io/{game}/v{version}/?sessionID={sessionID}&rgs_url={rgs_url}&lang={lang}&currency={currency}&device={device}&social={social}&demo={demo}
```

| Field | Description |
|---|---|
| `sessionID` | Unique session ID for the player. Required for every request. |
| `rgs_url` | The RGS host for authentication, bet and round requests. Never hardcode it: it can change at any time. |
| `lang` | Language the game should be displayed in. |
| `currency` | The player's currency code, the same value `/wallet/authenticate` returns in `balance.currency`. |
| `device` | `desktop`, `mobile` or `tablet`. |
| `social` | `true` when the operator is a social (sweepstakes) casino; matches `config.jurisdiction.socialCasino`. |
| `demo` | `true` for a demo (play-money) launch. |

`rgs_url` is a bare host name with no scheme, for example `rgs2.engine.io`. Prefix it with `https://` and append the path:

```js
const params = new URLSearchParams(window.location.search)
const response = await fetch(`https://${params.get("rgs_url")}/wallet/authenticate`, {
  method: "POST",
  body: JSON.stringify({ sessionID: params.get("sessionID") }),
})
```

## Language

`lang` should be an ISO 639-1 code. It carries whatever the operator sent, so it can be empty or a code outside the
list. **Fall back to English for any value you don't support.**

Supported: `ar` Arabic, `da` Danish, `de` German, `en` English, `es` Spanish, `fi` Finnish, `fr` French, `hi` Hindi,
`id` Indonesian, `ja` Japanese, `ko` Korean, `pl` Polish, `pt` Portuguese, `ru` Russian, `tr` Turkish, `vi` Vietnamese,
`zh` Chinese.

## Money

Monetary values are integers with six decimal places of precision. Amounts are JSON numbers, not strings.

| Value | Actual amount |
|---|---|
| 100,000 | 0.1 |
| 1,000,000 | 1 |
| 10,000,000 | 10 |
| 100,000,000 | 100 |

A $1 bet passes `1000000` as the amount. Currency affects only the display layer, never gameplay logic.

## Supported currencies

Fiat decimals follow ISO 4217 minor units, except IDR, which is shown without decimals. Crypto shows at most 6 decimals.
Symbols that are letter codes, and `kr`, `zł`, `₫`, `GC` and `SC`, go **after** the amount.

| Code | Symbol | Decimals | Example | Code | Symbol | Decimals | Example |
|---|---|---|---|---|---|---|---|
| USD | $ | 2 | $10.00 | CAD | CA$ | 2 | CA$10.00 |
| JPY | ¥ | 0 | ¥10 | EUR | € | 2 | €10.00 |
| RUB | ₽ | 2 | ₽10.00 | CNY | CN¥ | 2 | CN¥10.00 |
| PHP | ₱ | 2 | ₱10.00 | INR | ₹ | 2 | ₹10.00 |
| IDR | Rp | 0 | Rp10 | KRW | ₩ | 0 | ₩10 |
| BRL | R$ | 2 | R$10.00 | MXN | MX$ | 2 | MX$10.00 |
| DKK | kr | 2 | 10.00 kr | PLN | zł | 2 | 10.00 zł |
| VND | ₫ | 0 | 10 ₫ | TRY | ₺ | 2 | ₺10.00 |
| CLP | CLP | 0 | 10 CLP | ARS | ARS | 2 | 10.00 ARS |
| PEN | S/ | 2 | S/10.00 | NGN | ₦ | 2 | ₦10.00 |
| SAR | SAR | 2 | 10.00 SAR | ILS | ₪ | 2 | ₪10.00 |
| AED | AED | 2 | 10.00 AED | TWD | NT$ | 2 | NT$10.00 |
| NOK | kr | 2 | 10.00 kr | KWD | KD | 3 | KD10.000 |
| JOD | JD | 3 | JD10.000 | CRC | ₡ | 2 | ₡10.00 |
| TND | TND | 3 | 10.000 TND | SGD | SG$ | 2 | SG$10.00 |
| MYR | RM | 2 | RM10.00 | OMR | OMR | 3 | 10.000 OMR |
| QAR | QAR | 2 | 10.00 QAR | BHD | BD | 3 | BD10.000 |
| PKR | ₨ | 2 | ₨10.00 | EGP | EGP | 2 | 10.00 EGP |
| NZD | NZ$ | 2 | NZ$10.00 | BOB | Bs | 2 | Bs10.00 |
| GHS | GH₵ | 2 | GH₵10.00 | KES | KSh | 2 | KSh10.00 |
| MAD | MAD | 2 | 10.00 MAD | BAM | KM | 2 | KM10.00 |
| ISK | kr | 0 | 10 kr | TZS | TSh | 2 | TSh10.00 |
| UGX | USh | 0 | USh10 | XOF | CFA | 0 | 10 CFA |
| AUD | A$ | 2 | A$10.00 | BWP | P | 2 | P10.00 |
| GEL | ₾ | 2 | ₾10.00 | HNL | L | 2 | L10.00 |
| JMD | J$ | 2 | J$10.00 | KGS | KGS | 2 | 10.00 KGS |
| MZN | MZN | 2 | 10.00 MZN | PGK | K | 2 | K10.00 |
| TMT | TMT | 2 | 10.00 TMT | TTD | TT$ | 2 | TT$10.00 |
| UAH | ₴ | 2 | ₴10.00 | XCD | EC$ | 2 | EC$10.00 |
| APE | APE | 4 | 10.0000 APE | BCH | BCH | 6 | 10.000000 BCH |
| BNB | BNB | 6 | 10.000000 BNB | BTC | BTC | 6 | 10.000000 BTC |
| BUSD | BUSD | 2 | 10.00 BUSD | CRO | CRO | 4 | 10.0000 CRO |
| DAI | DAI | 2 | 10.00 DAI | DOGE | DOGE | 4 | 10.0000 DOGE |
| EOS | EOS | 4 | 10.0000 EOS | ETH | ETH | 6 | 10.000000 ETH |
| LINK | LINK | 4 | 10.0000 LINK | LTC | LTC | 6 | 10.000000 LTC |
| POL | POL | 4 | 10.0000 POL | SAND | SAND | 4 | 10.0000 SAND |
| SHIB | SHIB | 0 | 10 SHIB | SOL | SOL | 6 | 10.000000 SOL |
| TRUMP | TRUMP | 4 | 10.0000 TRUMP | TRX | TRX | 4 | 10.0000 TRX |
| UNI | UNI | 4 | 10.0000 UNI | USDC | USDC | 2 | 10.00 USDC |
| USDT | USDT | 2 | 10.00 USDT | XRP | XRP | 4 | 10.0000 XRP |
| XGC | GC | 2 | 10.00 GC | XSC | SC | 2 | 10.00 SC |
| XEC | SC | 2 | 10.00 SC | XRC | SC | 2 | 10.00 SC |
| WRW | SC | 2 | 10.00 SC | | | | |

Social casino currencies: `XGC` (Stake Gold Coin), `XSC` (Stake Cash), `XEC` (Stake Euro Cash), `XRC` and `WRW` (Sweeps Coin).

Rules that catch games out:

- **The RGS may return a code that is not in this table.** Handle unknown codes: show the code after the amount with 2 decimals.
- Codes are 3 to 5 letters and not all ISO 4217. `Intl.NumberFormat` with `style: 'currency'` throws a `RangeError`
  for any code that is not exactly three letters (USDT, TRUMP, DOGE), so never pass the code to it without a fallback.

### Display helper

```ts
type Meta = { symbol: string; decimals: number; symbolAfter?: boolean }
// CurrencyMeta: one entry per row of the table above, e.g.
//   USD: { symbol: '$', decimals: 2 },  JPY: { symbol: '¥', decimals: 0 },
//   DKK: { symbol: 'kr', decimals: 2, symbolAfter: true },  BTC: { symbol: 'BTC', decimals: 6, symbolAfter: true },
//   XSC: { symbol: 'SC', decimals: 2, symbolAfter: true }
declare const CurrencyMeta: Record<string, Meta>

type Balance = { amount: number; currency: string }

function DisplayBalance(balance: Balance): string {
  // Unknown code: show the code behind the value.
  const meta = CurrencyMeta[balance.currency] ?? { symbol: balance.currency, decimals: 2, symbolAfter: true }
  // RGS amounts carry six decimal places: 1000000 is 1.00.
  const formattedAmount = (balance.amount / 1_000_000).toFixed(meta.decimals)
  return meta.symbolAfter ? `${formattedAmount} ${meta.symbol}` : `${meta.symbol}${formattedAmount}`
}
```

`symbolAfter` is true for: DKK, PLN, VND, CLP, ARS, SAR, AED, NOK, TND, OMR, QAR, EGP, MAD, ISK, XOF, KGS, MZN, TMT, every
crypto code, and XGC, XSC, XEC, XRC, WRW.

## Bet levels

Bet levels are not mandatory, but a bet must:

- fall between `minBet` and `maxBet` (from `/wallet/authenticate`), and
- be divisible by `stepBet`.

A bet that breaks either rule is rejected with `400 ERR_VAL`. Use the predefined `betLevels` to guide players.

```json
{ "minBet": 100000, "maxBet": 1000000000, "stepBet": 10000, "betLevels": [100000, 200000, 400000, 600000, 1000000000] }
```

### Minimum bet sizes

New submissions should support small bet denominations (USD): `$0.01, $0.02, $0.05, $0.10, …`. Small bets need extra
decimals when showing wins:

- minimum win ≥ 0.1x → **three** decimal places (0.1x × $0.01 = $0.001)
- minimum win < 0.1x → **four** decimal places

Recommended: show the extra precision only when the base bet is under $0.10. The balance never needs more than two
decimals; only in-game **wins** must show the exact amount.

## Bet modes and cost multipliers

A game may have several bet modes (see the Math SDK docs). In a play request, `amount` is the **base bet**. The player
is debited:

```
debit = base bet amount × bet mode cost multiplier
```

`/wallet/authenticate` returns each mode's `costMultiplier` and its own `maxBet` in `config.gameModes`.

## Wallet endpoints

The wallet endpoints manage the player's session, bets and balance; the RGS relays balance, bet and payout calls to the
operator's wallet. Send every request as a JSON `POST` to the host in `rgs_url`, prefixed with `https://`.
**Field names are case-sensitive.**

### `POST /wallet/authenticate`

Validates a `sessionID` with the operator. Must be called before the other endpoints.

```json
{ "sessionID": "xxxxxxx" }
```

```json
{
  "balance": { "amount": 100000, "currency": "USD" },
  "config": {
    "minBet": 100000, "maxBet": 1000000000, "stepBet": 100000, "defaultBetLevel": 1000000, "betLevels": [],
    "gameModes": [ { "mode": "BASE", "costMultiplier": 1, "maxBet": 1000000000 } ],
    "user": { "id": "xxxxxx" },
    "jurisdiction": {
      "socialCasino": false, "disabledFullscreen": false, "disabledTurbo": false, "disabledSuperTurbo": false,
      "disabledAutoplay": false, "disabledSlamstop": false, "disabledSpacebar": false, "disabledBuyFeature": false,
      "displayNetPosition": false, "displayRTP": false, "displaySessionTimer": false, "minimumRoundDuration": 0
    }
  },
  "round": {}
}
```

- `config.gameModes` lists each playable bet mode with its cost multiplier and the largest bet allowed in that mode.
- `config.user.id` is a stable, hashed identifier for the player.
- `config.jurisdiction` switches features per operator. A game should honour every one: hide or disable fullscreen,
  turbo, super turbo, autoplay, slam-stop, the Space bar and feature buys when their `disabled…` flag is true; show net
  position, RTP and a session timer when their `display…` flag is true; and keep every round at least
  `minimumRoundDuration` long. `socialCasino` switches to social wording and currencies.
- `round` is only present when the player has an unfinished round, with the same shape as the round from `/wallet/play`.
  Frontends should resume it. `round.event` holds the last value recorded with `/bet/event`, if any.

### `POST /wallet/balance`

Retrieves the current balance. Useful for periodic balance updates.

```json
{ "sessionID": "xxxxxx" }
```
```json
{ "balance": { "amount": 100000, "currency": "USD" } }
```

### `POST /wallet/play`

Starts a round and debits the bet. `amount` is the **base bet** (integer, six decimal places); the debit is `amount ×`
the mode's cost multiplier. `mode` is the bet mode name.

```json
{ "amount": 100000, "sessionID": "xxxxxxx", "mode": "BASE" }
```
```json
{
  "balance": { "amount": 100000, "currency": "USD" },
  "round": { "betID": 123456, "amount": 100000, "payout": 200000, "payoutMultiplier": 2, "active": true, "mode": "BASE", "state": [] }
}
```

`state` holds the game events for the round. If `active` is `false`, the round paid nothing and is already closed;
otherwise call `/wallet/end-round` once the round has finished playing.

### `POST /wallet/end-round`

Completes the active round, paying out any win and ending all activity for that round.

```json
{ "sessionID": "xxxxxx" }
```
```json
{ "balance": { "amount": 100000, "currency": "USD" } }
```

### `POST /bet/event`

Records how far the player has got through the active round, for resuming after a disconnect:
`/wallet/authenticate` returns it as `round.event`. `event` is a non-empty string of **at most 32 bytes**, and is only
stored while a round is active.

```json
{ "sessionID": "xxxxxx", "event": "xxxxxx" }
```
```json
{ "event": "xxxxxx" }
```

## Response codes

Errors return a JSON body with an `ERR_*` code and a short message, e.g. `{ "error": "ERR_VAL", "message": "invalid amount" }`.

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `ERR_VAL` | Invalid request: an unknown or unauthenticated session, a session too old to place new bets, a bet outside the bet levels, an unknown mode, a play while a round is already active, or an end-round with no active round. |
| 400 | `ERR_IPB` | Insufficient player balance. |
| 400 | `ERR_GLE` | Gambling limits exceeded. |
| 429 | `ERR_ACT` | Slow down. The provably fair draw could not be taken; retry shortly. |
| 500 | `ERR_GEN` | General server error. |

Some responses carry no `ERR_*` body, so never assume the body is JSON with an `error` field:

- `400` with a plain `Bad Request` body: the request is not valid JSON, has a field of the wrong type, or the `sessionID` is malformed.
- `423` on `/wallet/play`: new bets are paused, for example during maintenance. Balance and end-round calls still work, so open rounds can be settled.
- `429` on a demo launch: too many requests from the player's IP address.

## Example integration: fifty-fifty

Engine's tutorial game shows the whole flow in its smallest form:

- Call `/wallet/play`. There is a 50/50 chance of 2x the bet back, or losing the 1x bet.
- Show the balance and the outcome of the last completed round (the tutorial also shows each round's JSON).
- If the win is greater than 0, call `/wallet/end-round` to finalise the bet, exactly as a custom frontend must.
  A round that pays nothing is already closed by `/wallet/play`.

A minimal client that follows the rules above:

```js
const q = new URLSearchParams(location.search)
const rgs = (path, body) => fetch(`https://${q.get("rgs_url")}${path}`, { method: "POST", body: JSON.stringify({ sessionID: q.get("sessionID"), ...body }) })
  .then(async r => { const text = await r.text(); let data; try { data = JSON.parse(text) } catch { data = { error: "HTTP_" + r.status, message: text } }
    if (!r.ok) throw Object.assign(new Error(data.message || data.error), { code: data.error, status: r.status }); return data })

const auth = await rgs("/wallet/authenticate")              // once, on load
let balance = auth.balance, bet = auth.config.defaultBetLevel
if (auth.round?.active) { bet = auth.round.amount /* resume it from auth.round.event, then end it */ }

async function play(mode = "BASE") {
  const cost = bet * (auth.config.gameModes.find(m => m.mode === mode)?.costMultiplier ?? 1)
  if (balance.amount < cost) return showMessage("Not enough balance")        // never send the request
  const { round, balance: b } = await rgs("/wallet/play", { amount: bet, mode })
  balance = b
  await animate(round.state)
  if (round.active) balance = (await rgs("/wallet/end-round")).balance       // only rounds that are still open
}
```

## Math publication

Published math files must follow the file format exactly, or publication fails. See the `stake-math-sdk` and
`kit-slot-engine` skills and the Maths panel's Stake checks.
