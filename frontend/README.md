# SpawnClaw Frontend

Next.js frontend for SpawnClaw - A crypto-native platform that spawns AI agent instances in under 1 minute.

## Features

- **Wallet Authentication** - Connect with crypto wallet (MetaMask)
- **Instance Management** - Create, view, and stop AI agent instances
- **Instance Creation Wizard** - Step-by-step configuration flow
- **Real-time Status** - Automatic status polling for instances
- **Dashboard** - Overview of all your instances
- **Instance Details** - Detailed view of each instance

## Tech Stack

- **Next.js 14** - React framework
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **Web3** - Wallet integration
- **SWR** - Data fetching

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env.local` file:
```bash
cp .env.example .env.local
```

3. Configure environment variables:
```
NEXT_PUBLIC_API_URL=http://localhost:3000
```

4. Run development server:
```bash
npm run dev
```

5. Open [http://localhost:3000](http://localhost:3000) in your browser

## Building

```bash
npm run build
npm start
```

## Pages

### `/`
Landing page with:
- Hero section
- Features overview
- How it works
- Supported AI providers

### `/dashboard`
Main dashboard with:
- Instance list
- Status indicators
- Quick actions
- Resource usage
- Real-time updates

### `/dashboard/create`
Instance creation wizard with 4 steps:
1. **Choose Activator** - General purpose agent
2. **Select AI Provider** - Anthropic, OpenAI, Gemini, etc.
3. **Choose Channel** - Telegram or WhatsApp
4. **Confirm & Deploy** - Review and deploy

### `/dashboard/instances/[id]`
Instance details page with:
- Instance information
- Resource usage
- Quick actions
- Channel configuration
- Support links

## Components

### WalletProvider
Context provider for wallet state and authentication.

### ConnectWallet
Button component to connect/disconnect wallet.

### Navbar
Main navigation bar with logo and wallet connection.

## API Integration

The frontend communicates with the Control Plane API using the `apiClient` class in `lib/api.ts`.

**Methods:**
- `getInstances()` - Fetch all user instances
- `getInstance(id)` - Fetch specific instance
- `createInstance(data)` - Create new instance
- `stopInstance(id)` - Stop instance
- `getInstanceStatus(id)` - Get instance status

## Authentication

Uses Web3 wallet authentication:
1. User clicks "Connect Wallet"
2. MetaMask (or compatible wallet) prompts for connection
3. Wallet address stored in localStorage
4. Address used as auth token for API calls

## Real-time Updates

Instances are polled automatically:
- Pending/initializing instances: Poll every 3 seconds
- Running/stopped instances: No polling (user can refresh)

## Styling

Uses Tailwind CSS with custom colors:
- Primary: `#6366f1` (indigo)
- Secondary: `#8b5cf6` (purple)
- Dark: `#0f172a` (slate-900)
- Darker: `#020617` (slate-950)

## Development

### File Structure

```
app/
├── page.tsx                 # Landing page
├── layout.tsx               # Root layout
├── globals.css              # Global styles
└── dashboard/
    ├── page.tsx             # Dashboard
    ├── create/page.tsx      # Instance creation wizard
    └── instances/[id]/page.tsx # Instance details

components/
├── WalletProvider.tsx        # Wallet context
├── ConnectWallet.tsx         # Connect button
└── Navbar.tsx               # Navigation bar

lib/
└── api.ts                   # API client
```

### Adding New Pages

1. Create file in `app/` directory
2. Export default component
3. Use `useWallet()` for authentication
4. Use `apiClient` for API calls

## Production

### Environment Variables

```bash
NEXT_PUBLIC_API_URL=https://api.spawnclaw.com
```

### Build

```bash
npm run build
```

### Start

```bash
npm start
```

### Deployment

Deploy to Vercel, Netlify, or any platform that supports Next.js:
```bash
vercel deploy
```

## Known Limitations

- Simple wallet authentication (no signature verification yet)
- No payment integration yet (Phase 4)
- Basic error handling
- No rate limiting on API calls
- No WebSocket for real-time updates

## Next Steps (Phase 4)

- [ ] Payment integration ($10 package)
- [ ] Wallet signature verification
- [ ] Usage tracking display
- [ ] Billing dashboard
- [ ] Rate limiting
- [ ] WebSocket real-time updates
- [ ] User profile management
- [ ] Activity logs
- [ ] Advanced configuration options

## Troubleshooting

### Wallet Not Connecting

1. Make sure MetaMask is installed
2. Check browser console for errors
3. Try refreshing the page
4. Check if wallet is on correct network

### API Calls Failing

1. Check NEXT_PUBLIC_API_URL is correct
2. Verify Control Plane API is running
3. Check browser console for CORS errors
4. Verify wallet is connected

### Instances Not Loading

1. Check browser console for errors
2. Verify API is accessible
3. Check Network tab for failed requests
4. Refresh the page

## License

MIT
