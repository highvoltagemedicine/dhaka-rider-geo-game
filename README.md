# Dhaka Rider Geo Trainer (PWA — Next.js + Supabase)

Geolocation training game built for delivery riders covering **Gulshan**, **Banani**, and **Baridhara**.

## Built-In Rules
- **20 Unique Addresses per Set**: Strictly **8 Gulshan** (5 text pin-drop + 3 Street View), **8 Banani** (5 text + 3 Street View), and **4 Baridhara** (2 text + 2 Street View).
- **No Repeats Across Passed Sets**: Passed runs (95%+ / 19+ out of 20) lock those 20 addresses for that rider. Failed runs stay reusable with **0-hour cooldown**.
- **5-Stamp Qualifier → Final Exam → BDT 1,000**: Riders earn 5 Qualifier Stamps (95%+ each) to unlock the supervised Final Exam, which automatically logs a `cert_1000` (BDT 1,000) reward upon passing.
- **Top 50 Customers Ready**: When your customer database is ready, import addresses with `source = 'customer_db'` and `is_top_50 = true`. The `rider_cert_status` view and `draw_exam_set` function automatically prioritize and track them—without requiring any code changes.

## Quick Setup
1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Create Supabase tables & RPCs**:
   Open your Supabase SQL Editor and run `supabase/schema.sql`.
3. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and add your Supabase keys + Google Maps JavaScript API & Street View Static API keys.
4. **Seed verified addresses**:
   Insert at least **120 verified addresses** (`48` Gulshan, `48` Banani, `24` Baridhara) into `public.addresses` with `verified = true` so riders can complete all 5 unique qualifier sets + the Final Exam.
5. **Run locally or deploy to Vercel**:
   ```bash
   npm run dev
   ```
   On Android Chrome, open your deployed URL and tap **Add to Home Screen** to install as a standalone PWA.
