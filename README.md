# PR.SOCIAL Desk

Logiciel web ho an'ny **API Worker** an'ny PR.SOCIAL (<https://api.pr.social/docs/worker>), amin'ny **Next.js + Supabase**, azo apetraka amin'ny **Vercel**.

Maka ny task (follow/like...) ho an'ny kaontinao, mampiseho ny rohy, ary mandefa ny fanamarinana rehefa **vita nataonao** ny action. Mitahiry ny tantara sy ny statistika isan'andro/karazana.
**Tsy manao** follow/like/commentaire ho azy amin'ny Instagram/TikTok (mandika ny fitsipiky ireo tambajotra izany): ianao no manao azy.

## Rafitra
- `public/app.html`, `public/login.html` - interface (tsy mila bundler)
- `middleware.ts` - fiarovana: tsy misy session = mankany `/login`; `/api/*` = 401
- `app/api/[...slug]/route.ts` - API (task, kaonty, services, statistika, CSV)
- `app/api/auth/*` - fidirana, famoronana kaonty, fivoahana (Supabase Auth)
- `lib/crypto.ts` - API key PR.SOCIAL voarindra AES-256-GCM alohan'ny fitahirizana
- `supabase/migrations/*.sql` - tabilao + RLS (olona tsirairay: data-ny ihany)

## Fametrahana

### 1. Supabase
1. Mamorona projet ao amin'ny <https://supabase.com>.
2. Apetraho ny SQL ao amin'ny `supabase/migrations/20261213000000_init.sql` (SQL Editor, na `supabase db push`).
3. Authentication -> Providers -> Email: avelao. Raha tsy te hanamarina mailaka ianao dia vonoy ny "Confirm email".
4. Alaivo ao amin'ny Project Settings -> API: **Project URL** sy **anon (publishable) key**.

### 2. Variables
Jereo ny `.env.example`:

| Variable | Fanazavana |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL an'ny projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/publishable key (azo ahitana, voaaro amin'ny RLS) |
| `TOKEN_ENC_KEY` | fanalahidy 32 byte base64: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `ALLOWED_EMAILS` | (safidy) mailaka mahazo mamorona kaonty, misaraka amin'ny koma |

**Aza** asiana `service_role` key: tsy ilaina.

### 3. Vercel
1. Import ny repo GitHub ao amin'ny Vercel (Framework: Next.js, voafantina ho azy).
2. Ampio ireo variables etsy ambony (Production sy Preview).
3. Deploy. Midira, dia ao amin'ny **Settings** no apetraka ny API key PR.SOCIAL.

### Fampandrosoana eo an-toerana
```bash
cp .env.example .env.local   # fenoy
npm install
npm run dev                  # http://localhost:3000
npm run typecheck && npm test
```

## Fiarovana
- RLS amin'ny tabilao rehetra; ny API key PR.SOCIAL dia voarindra ary ny server ihany no mamaky azy.
- Fiarovana CSRF (header `X-PRDesk` + Origin) amin'ny POST rehetra.
- Ny CSV dia miaro amin'ny formula injection.
- Ny fitsipiky ny Instagram/TikTok sy ny PR.SOCIAL dia tokony harahina: ny commentaire Instagram dia tsy omena software.
