#!/bin/bash

# VibeForge Deployment Script
# This script automates the frontend deployment process

set -e  # Exit on error

echo "========================================="
echo "VibeForge Frontend Deployment"
echo "========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if we're in the right directory
if [ ! -f "frontend_app/package.json" ]; then
    echo -e "${RED}Error: package.json not found in frontend_app/${NC}"
    echo "Please run this script from the project root directory"
    exit 1
fi

# Step 1: Check dependencies
echo -e "${YELLOW}[1/5]${NC} Checking dependencies..."
cd frontend_app
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
else
    echo -e "${GREEN}✓ Dependencies already installed${NC}"
fi
cd ..

# Step 2: Verify configuration
echo -e "${YELLOW}[2/5]${NC} Verifying configuration files..."
required_files=("frontend_app/tailwind.config.js" "frontend_app/postcss.config.js" "frontend_app/vite.config.js" "frontend_app/tsconfig.json")
for file in "${required_files[@]}"; do
    if [ ! -f "$file" ]; then
        echo -e "${RED}✗ Missing: $file${NC}"
        exit 1
    fi
done
echo -e "${GREEN}✓ All configuration files present${NC}"

# Step 3: Run linting
echo -e "${YELLOW}[3/5]${NC} Running ESLint..."
cd frontend_app
npm run lint || echo -e "${YELLOW}⚠ Lint warnings detected (non-fatal)${NC}"
cd ..

# Step 4: Build production bundle
echo -e "${YELLOW}[4/5]${NC} Building production bundle..."
cd frontend_app
npm run build
echo -e "${GREEN}✓ Build successful${NC}"
cd ..

# Step 5: Display deployment instructions
echo ""
echo -e "${YELLOW}[5/5]${NC} Deployment Instructions"
echo "========================================="
echo ""
echo -e "${GREEN}✓ Build complete!${NC}"
echo ""
echo "Choose your deployment method:"
echo ""
echo "Option A: Vercel CLI"
echo "  $ npm i -g vercel"
echo "  $ vercel deploy --prod"
echo ""
echo "Option B: GitHub + Vercel (Recommended)"
echo "  1. Push to GitHub"
echo "  2. Connect repo to Vercel dashboard"
echo "  3. Auto-deploy on push"
echo ""
echo "Option C: Manual Upload"
echo "  Upload the 'frontend_app/dist/' folder to your hosting"
echo ""
echo "Pre-deployment checklist:"
echo "  [ ] .env.local configured with API_URL"
echo "  [ ] All required environment variables set"
echo "  [ ] Backend API is accessible"
echo ""
echo "========================================="
echo ""
