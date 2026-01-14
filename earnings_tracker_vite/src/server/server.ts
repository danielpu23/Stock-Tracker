import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";

dotenv.config();
const app = express();
const PORT = 3000;

app.get("/api/earnings/:symbol", async (req, res) => {
  try {
    const symbol = req.params.symbol;

    const url = `https://finnhub.io/api/v1/calendar/earnings?symbol=${symbol}&from=2024-01-01&to=2026-12-31&token=${process.env.FINNHUB_API_KEY}`;

    const result = await fetch(url);

    if (!result.ok) {
      return res
        .status(result.status)
        .json({ error: "Finnhub request failed" });
    }

    const json = await result.json();
    res.json(json);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

(async () => {
  const res = await fetch("http://localhost:3000/api/earnings/AAPL");
  const data = await res.json();
  console.log(data);
})();

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
