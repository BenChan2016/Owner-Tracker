# Owner-Tracker

Next.js portfolio tracker (SQLite + Yahoo Finance). Bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Recreate with Google Gemini

Copy [GEMINI_RECREATE.md](./GEMINI_RECREATE.md) into Gemini for a full spec to rebuild this app from scratch (read-only until you say “start building phase 1”).

## Tests

```bash
npm run test:fiscal-dividend   # FY dividend policy (≤1 final per FY)
npm run test:fx                # FX / fiscal currency conversions
npm run test:currency          # Mixed-currency weights and HKD aggregates
npm run test:dividend          # Legacy dividend calculation helpers
```

See [docs/CURRENCY_CONVERSION.md](./docs/CURRENCY_CONVERSION.md) and [docs/FISCAL_DIVIDEND_POLICY.md](./docs/FISCAL_DIVIDEND_POLICY.md).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
