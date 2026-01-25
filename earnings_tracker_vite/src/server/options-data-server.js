import express from "express";
import YahooFinance from "yahoo-finance2";
import dotenv from "dotenv";

const app = express();
const PORT = 3000;
const yahooFinance = new YahooFinance();

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

app.get("/api/options-data", async (req, res) => {
  try {
    let symbol = "AAPL";
    const options = await yahooFinance.options(symbol);

    if (!options?.expirationDates?.length) {
      return res.status(400).json({ error: "No Yahoo options data available" });
    }

    res.json(options.expirationDates);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

(async () => {
  const optionsData = await fetch("http://localhost:3000/api/options-data");
  const expirationDates = await optionsData.json();
  console.log(expirationDates);
})();
