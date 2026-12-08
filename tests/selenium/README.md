# Selenium browser testing

The suite uses Selenium WebDriver and Chrome. There is no additional test framework.

## Run locally

Install Node.js 20.19+ and Google Chrome, then run:

```sh
npm install
docker compose up -d --build --wait
```

In PowerShell:

```powershell
$env:TEST_BASE_URL = 'http://localhost:8080'
npm.cmd test
```

In bash:

```sh
TEST_BASE_URL=http://localhost:8080 npm test
```

Without Docker, build and start the app with your development MongoDB, run `npm run seed`, and use `http://localhost:3000` (the default). Use a development database. Search expectations assume the demo seed products; adjust `data/search.csv` for a different catalog. Selenium Manager downloads a matching Chrome driver on first run, which requires internet access. Set `HEADLESS=false` to watch Chrome.

## Current checks

- Extract displayed product names and prices into `products.json`; validate names and currency formatting.
- Read search cases from CSV, including a search with no results.
- Check guests are redirected from the admin dashboard to sign-in.
- Check empty sign-in and tracking forms are invalid.
- Add an available product, reload the cart, and check it persists.
- Check checkout rejects missing card details.
- Select a repair and check booking requires a day and time.

These checks do not submit successful orders or bookings, or prove API authorization, token rotation, stock concurrency, or booking capacity. There is no public registration or customer login in this app. The CSV uses simple, unquoted two-column rows without embedded commas.

## Reports

Each run creates a timestamped folder under `test-results/` containing `results.json`, browser logs in `browser.jsonl`, extracted products, and screenshots for failed scenarios. Reports exclude entered passwords and payment fields. A failed scenario or setup error exits with a nonzero status. GitHub Actions starts a seeded Docker environment and uploads the reports, including on failure.

Only claim passing coverage or test counts on your resume after running the suite successfully.
