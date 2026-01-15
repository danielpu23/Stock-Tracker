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

app.use((req, res) => {
  res.status(404).send("404 - Page not found");
});

(async () => {
  const res = await fetch("http://localhost:3000/api/earnings/AAPL");
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
})();

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
