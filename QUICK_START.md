# VibeForge - Quick Start Deployment Guide

## TL;DR - Deploy in 3 Steps

### Step 1: Setup & Verify
```bash
cd frontend_app
cp .env.example .env.local
# Edit .env.local and add your API_URL

# Verify deployment readiness
npm run check-deploy
```

### Step 2: Build
```bash
npm install  # If dependencies not installed
npm run build
```

### Step 3: Deploy
```bash
# Option A: Vercel CLI (fastest)
npm install -g vercel
vercel deploy --prod

# Option B: GitHub + Vercel (recommended for CI/CD)
git push origin main
# Auto-deploys from Vercel dashboard

# Option C: Any Hosting (upload dist/ folder)
# Copy the frontend_app/dist folder to your hosting
```

---

## Pre-Flight Checklist (2 min)

```
✅ Node.js v18+ installed
✅ npm dependencies locked (package-lock.json)
✅ Configuration files present:
   - tailwind.config.js
   - postcss.config.js
   - vite.config.js
   - tsconfig.json
✅ .env.local configured
✅ No build errors: npm run build ✓
```

---

## Commands Cheat Sheet

| Command | Purpose | Location |
|---------|---------|----------|
| `npm start` | Dev server (hot reload) | `frontend_app/` |
| `npm run build` | Production build | `frontend_app/` |
| `npm run preview` | Preview production build | `frontend_app/` |
| `npm run lint` | Check code quality | `frontend_app/` |
| `npm run check-deploy` | Verify deployment readiness | `frontend_app/` |
| `npm audit` | Security check | `frontend_app/` |

---

## Key Dependencies at a Glance

| Package | Version | Why We Use It |
|---------|---------|---------------|
| React | 19.2.0 | Frontend framework |
| Vite | 7.2.2 | Build tool (fast!) |
| TailwindCSS | 3.4.18 | Styling |
| Radix UI | ~2.0 | Accessible components |
| React Query | 5.90.8 | Data fetching |
| React Router | 7.9.6 | Navigation |
| Framer Motion | 12.23.26 | Animations |

---

## Environment Variables

Required in `.env.local`:
```env
VITE_API_URL=https://your-api.com/api
VITE_APP_NAME=VibeForge
VITE_ENVIRONMENT=production
```

---

## Troubleshooting

### Build fails?
```bash
rm -rf node_modules package-lock.json
npm install
npm run build
```

### Port 5173 in use?
```bash
# Port will auto-increment to 5174, 5175, etc.
npm start
```

### API calls not working?
```bash
# Check .env.local
cat .env.local
# Verify VITE_API_URL is correct
```

### Deployment fails?
Check:
1. `.env.local` exists with all variables
2. `npm run build` works locally
3. Node.js version >= 18
4. All dependencies installed

---

## Performance Check

After deployment, verify:
- ✅ Page loads in < 2 seconds
- ✅ No console errors (F12 → Console)
- ✅ Lighthouse score > 80
- ✅ Mobile responsive
- ✅ API calls working

Run: `npm run build` locally and check `frontend_app/dist/` size

---

## Documentation References

Need more info? Read:
- **DEPLOYMENT_SUMMARY.md** - Overview of what was checked
- **DEPLOYMENT.md** - Detailed deployment guide
- **DEPENDENCY_AUDIT.md** - Complete dependency analysis

---

## Status: ✅ READY TO DEPLOY

All dependencies verified  
All configurations complete  
All files in place  
**Go ahead and deploy!**

---

**Questions?** Check the detailed docs or contact support.
