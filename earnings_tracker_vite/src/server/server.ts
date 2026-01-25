import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";

dotenv.config();
const app = express();
const PORT = 3000;

app.get("/api/earnings/:symbol", async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const currDate = new Date().toISOString().split("T")[0];
    const futureDate = new Date();
    futureDate.setMonth(futureDate.getMonth() + 10);
    const futureDateString = futureDate.toISOString().split("T")[0];

    const pastEarningsUrl = `https://finnhub.io/api/v1/stock/earnings?symbol=${symbol}&token=${process.env.FINNHUB_API_KEY}`;
    const upcomingEarningsUrl = `https://finnhub.io/api/v1/calendar/earnings?symbol=${symbol}&from=${currDate}&to=${futureDateString}&token=${process.env.FINNHUB_API_KEY}`;

    const pastEarningsResult = await fetch(pastEarningsUrl);
    if (!pastEarningsResult.ok) {
      return res
        .status(pastEarningsResult.status)
        .json({ error: "Finnhub request failed" });
    }
    const pastEarningsJson = await pastEarningsResult.json().catch((err) => {
      console.error("Error parsing past earnings JSON:", err);
      return [];
    });

    const futureEarningsResult = await fetch(upcomingEarningsUrl);

    if (!futureEarningsResult.ok) {
      return res
        .status(futureEarningsResult.status)
        .json({ error: "Finnhub request failed" });
    }

    const futureEarningsJson = await futureEarningsResult
      .json()
      .catch((err) => {
        console.error("Error parsing future earnings JSON:", err);
        return { earningsCalendar: [] };
      });

    res.json({
      past: pastEarningsJson,
      future: {
        earningsCalendar: futureEarningsJson.earningsCalendar
          ? [
              futureEarningsJson.earningsCalendar[
                futureEarningsJson.earningsCalendar.length - 1
              ],
            ]
          : [],
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/api/earnings-move/:symbol", async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const data = await getEarningsExpectedMove(symbol);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

function getNextFriday(dateStr) {
  const date = new Date(dateStr);
  date.setDate(date.getDate() + 1);
  while (date.getDay() !== 5) {
    date.setDate(date.getDate() + 1);
  }
  return date;
}

function toUnix(date) {
  return Math.floor(date.getTime() / 1000);
}

function findATMStrike(strikes, price) {
  return strikes.reduce((a, b) =>
    Math.abs(b - price) < Math.abs(a - price) ? b : a,
  );
}

async function getNextEarnings(symbol) {
  const today = new Date();
  const from = today.toISOString().split("T")[0];

  const to = new Date(new Date().setMonth(today.getMonth() + 12))
    .toISOString()
    .split("T")[0];

  const url = `https://finnhub.io/api/v1/calendar/earnings?symbol=${symbol}&from=${from}&to=${to}&token=${process.env.FINNHUB_API_KEY}`;

  const res = await fetch(url);
  const json = await res.json();

  if (!json.earningsCalendar?.length) {
    return null;
  }

  json.earningsCalendar.sort((a, b) => new Date(a.date) - new Date(b.date));

  return json.earningsCalendar[0].date;
}

async function getYahooExpirations(symbol) {
  const url = `https://query2.finance.yahoo.com/v7/finance/options/${symbol}`;
  const res = await fetch(url);
  const json = await res.json();

  if (!json.optionChain?.result?.length) {
    throw new Error("No Yahoo options data available");
  }

  return json.optionChain.result[0].expirationDates;
}

async function getOptionsChain(symbol, expirationTs) {
  const url = `https://query2.finance.yahoo.com/v7/finance/options/${symbol}?date=${expirationTs}`;
  const res = await fetch(url);
  const json = await res.json();

  if (!json.optionChain?.result?.length) {
    throw new Error("Options chain not found");
  }

  return json.optionChain.result[0];
}

async function getEarningsExpectedMove(symbol) {
  // 1. Earnings date
  const earningsDate = await getNextEarnings(symbol);
  if (!earningsDate) {
    return { symbol, message: "Earnings date not yet announced" };
  }

  // 2. Yahoo expirations
  const expirations = await getYahooExpirations(symbol);

  const earningsTs = toUnix(earningsDate);
  const expirationTs = expirations.find((ts) => ts > earningsTs);

  if (!expirationTs) {
    return {
      symbol,
      earningsDate,
      message: "No options expiration after earnings",
    };
  }

  // 3. Options chain
  const chain = await getOptionsChain(symbol, expirationTs);

  const stockPrice = chain.quote.regularMarketPrice;
  const options = chain.options[0];

  if (!options?.calls?.length || !options?.puts?.length) {
    throw new Error("Invalid options data");
  }

  // 4. ATM straddle
  const strikes = options.calls.map((c) => c.strike);
  const atmStrike = findATMStrike(strikes, stockPrice);

  const call = options.calls.find((c) => c.strike === atmStrike);
  const put = options.puts.find((p) => p.strike === atmStrike);

  if (!call || !put) {
    throw new Error("ATM options not found");
  }

  const straddlePrice = call.lastPrice + put.lastPrice;
  const expectedMovePercent = (straddlePrice / stockPrice) * 100;

  return {
    symbol,
    earningsDate,
    expiration: new Date(expirationTs * 1000).toISOString().split("T")[0],
    stockPrice,
    atmStrike,
    callPrice: call.lastPrice,
    putPrice: put.lastPrice,
    straddlePrice,
    expectedMovePercent: Number(expectedMovePercent.toFixed(2)),
  };
}

app.use((req, res) => {
  res.status(404).send("404 - Page not found");
});

(async () => {
  // const res = await fetch("http://localhost:3000/api/earnings/AAPL");
  // const data = await res.json();
  // console.log(JSON.stringify(data, null, 2));
  const resEarnings = await fetch(
    "http://localhost:3000/api/earnings-move/AAPL",
  );
  const dataEarnings = await resEarnings.json();
  console.log(JSON.stringify(dataEarnings, null, 2));
})();

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
